-- Applied to Supabase project rpkogiieegqgxqbzwxwo on 2026-11-29.
-- Canonical category table: public.product_categories.
-- Existing category IDs are retained; public.categories is left intact as an empty legacy table.

ALTER TABLE public.product_categories
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.product_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.product_categories TO authenticated;

CREATE OR REPLACE FUNCTION public.zune_product_categories_before_write()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
DECLARE v_invalid boolean := false;
BEGIN
  NEW.updated_at := pg_catalog.now();
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'A category cannot be its own parent' USING ERRCODE = '23514';
  END IF;
  WITH RECURSIVE ancestors(id,parent_id,path,has_cycle) AS (
    SELECT c.id,c.parent_id,ARRAY[c.id]::uuid[],false
    FROM public.product_categories c WHERE c.id=NEW.parent_id
    UNION ALL
    SELECT p.id,p.parent_id,a.path||p.id,p.id=ANY(a.path)
    FROM public.product_categories p JOIN ancestors a ON p.id=a.parent_id
    WHERE NOT a.has_cycle
  )
  SELECT EXISTS(SELECT 1 FROM ancestors WHERE id=NEW.id OR has_cycle) INTO v_invalid;
  IF v_invalid THEN
    RAISE EXCEPTION 'Category hierarchy cannot contain a cycle' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS product_categories_before_write ON public.product_categories;
CREATE TRIGGER product_categories_before_write
BEFORE INSERT OR UPDATE ON public.product_categories
FOR EACH ROW EXECUTE FUNCTION public.zune_product_categories_before_write();

CREATE OR REPLACE FUNCTION public.zune_products_sync_category_id()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
DECLARE v_root_name text; v_match_id uuid;
BEGIN
  IF NEW.category_id IS NOT NULL THEN
    WITH RECURSIVE ancestors(id,name,parent_id,depth) AS (
      SELECT c.id,c.name,c.parent_id,1 FROM public.product_categories c WHERE c.id=NEW.category_id
      UNION ALL
      SELECT p.id,p.name,p.parent_id,a.depth+1
      FROM public.product_categories p JOIN ancestors a ON p.id=a.parent_id
    )
    SELECT name INTO v_root_name FROM ancestors
    WHERE parent_id IS NULL ORDER BY depth DESC LIMIT 1;
    IF v_root_name IS NULL THEN
      RAISE EXCEPTION 'Selected category does not exist or has no root' USING ERRCODE = '23503';
    END IF;
    NEW.category := v_root_name;
    RETURN NEW;
  END IF;

  IF TG_OP='INSERT' OR NEW.category IS DISTINCT FROM OLD.category THEN
    SELECT c.id INTO v_match_id FROM public.product_categories c
    WHERE c.is_active=true
      AND pg_catalog.lower(pg_catalog.btrim(c.name))=pg_catalog.lower(pg_catalog.btrim(NEW.category))
    ORDER BY (c.parent_id IS NULL) DESC,c.sort_order,c.created_at LIMIT 1;
    IF v_match_id IS NOT NULL THEN
      NEW.category_id := v_match_id;
      WITH RECURSIVE ancestors(id,name,parent_id,depth) AS (
        SELECT c.id,c.name,c.parent_id,1 FROM public.product_categories c WHERE c.id=v_match_id
        UNION ALL
        SELECT p.id,p.name,p.parent_id,a.depth+1
        FROM public.product_categories p JOIN ancestors a ON p.id=a.parent_id
      )
      SELECT name INTO v_root_name FROM ancestors
      WHERE parent_id IS NULL ORDER BY depth DESC LIMIT 1;
      IF v_root_name IS NOT NULL THEN NEW.category := v_root_name; END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS products_sync_category_id ON public.products;
CREATE TRIGGER products_sync_category_id
BEFORE INSERT OR UPDATE OF category,category_id ON public.products
FOR EACH ROW EXECUTE FUNCTION public.zune_products_sync_category_id();

CREATE OR REPLACE FUNCTION public.zune_product_categories_sync_legacy_product_names()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
DECLARE v_root_name text;
BEGIN
  WITH RECURSIVE ancestors(id,name,parent_id,depth) AS (
    SELECT c.id,c.name,c.parent_id,1 FROM public.product_categories c WHERE c.id=NEW.id
    UNION ALL
    SELECT p.id,p.name,p.parent_id,a.depth+1
    FROM public.product_categories p JOIN ancestors a ON p.id=a.parent_id
  )
  SELECT name INTO v_root_name FROM ancestors
  WHERE parent_id IS NULL ORDER BY depth DESC LIMIT 1;
  IF v_root_name IS NOT NULL THEN
    WITH RECURSIVE descendants(id) AS (
      SELECT NEW.id
      UNION ALL
      SELECT c.id FROM public.product_categories c JOIN descendants d ON c.parent_id=d.id
    )
    UPDATE public.products p SET category=v_root_name
    WHERE p.category_id IN (SELECT id FROM descendants)
      AND p.category IS DISTINCT FROM v_root_name;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS categories_sync_legacy_product_names ON public.categories;
DROP TRIGGER IF EXISTS product_categories_sync_legacy_product_names ON public.product_categories;
CREATE TRIGGER product_categories_sync_legacy_product_names
AFTER UPDATE OF name,parent_id ON public.product_categories
FOR EACH ROW
WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.parent_id IS DISTINCT FROM NEW.parent_id)
EXECUTE FUNCTION public.zune_product_categories_sync_legacy_product_names();

-- Backfill only NULL category IDs with an exact active-name match. Preserve all existing IDs.
WITH matched AS (
  SELECT DISTINCT ON (p.id) p.id product_id,c.id category_id
  FROM public.products p JOIN public.product_categories c
    ON c.is_active=true
   AND pg_catalog.lower(pg_catalog.btrim(c.name))=pg_catalog.lower(pg_catalog.btrim(p.category))
  WHERE p.category_id IS NULL
  ORDER BY p.id,(c.parent_id IS NULL) DESC,c.sort_order,c.created_at
)
UPDATE public.products p SET category_id=matched.category_id
FROM matched WHERE p.id=matched.product_id;

CREATE OR REPLACE FUNCTION public.admin_create_category(
  p_name text,p_slug text,p_parent_id uuid DEFAULT NULL,
  p_image_url text DEFAULT NULL,p_sort_order integer DEFAULT 0,p_is_active boolean DEFAULT true
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_name,''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Category name must be 2 to 80 characters';
  END IF;
  IF pg_catalog.char_length(COALESCE(p_slug,'')) NOT BETWEEN 2 AND 100
     OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Category slug must use lowercase letters, numbers and hyphens';
  END IF;
  IF COALESCE(p_sort_order,0)<0 OR p_sort_order>100000 THEN
    RAISE EXCEPTION 'Invalid category sort order';
  END IF;
  IF p_image_url IS NOT NULL AND pg_catalog.char_length(p_image_url)>2048 THEN
    RAISE EXCEPTION 'Category image URL is too long';
  END IF;
  IF p_parent_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM public.product_categories c WHERE c.id=p_parent_id AND c.is_active=true
  ) THEN RAISE EXCEPTION 'Active parent category not found'; END IF;

  INSERT INTO public.product_categories(name,slug,parent_id,image_url,sort_order,is_active,deleted_at,deleted_by)
  VALUES(pg_catalog.btrim(p_name),p_slug,p_parent_id,
    NULLIF(pg_catalog.btrim(COALESCE(p_image_url,'')), ''),
    COALESCE(p_sort_order,0),COALESCE(p_is_active,true),NULL,NULL)
  RETURNING * INTO v_category;

  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_create','product_category',v_category.id::text,
    'Admin created product category',
    jsonb_build_object('name',v_category.name,'slug',v_category.slug,
      'parent_id',v_category.parent_id,'is_active',v_category.is_active),'success');
  RETURN jsonb_build_object('success',true,'category',to_jsonb(v_category));
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_category(
  p_id uuid,p_name text,p_slug text,p_parent_id uuid DEFAULT NULL,
  p_image_url text DEFAULT NULL,p_sort_order integer DEFAULT 0,p_is_active boolean DEFAULT true
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype; v_would_cycle boolean := false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  IF p_id IS NULL THEN RAISE EXCEPTION 'Category ID is required'; END IF;
  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(p_name,''))) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Category name must be 2 to 80 characters';
  END IF;
  IF pg_catalog.char_length(COALESCE(p_slug,'')) NOT BETWEEN 2 AND 100
     OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Category slug must use lowercase letters, numbers and hyphens';
  END IF;
  IF COALESCE(p_sort_order,0)<0 OR p_sort_order>100000 THEN
    RAISE EXCEPTION 'Invalid category sort order';
  END IF;
  IF p_image_url IS NOT NULL AND pg_catalog.char_length(p_image_url)>2048 THEN
    RAISE EXCEPTION 'Category image URL is too long';
  END IF;
  PERFORM 1 FROM public.product_categories WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF p_parent_id IS NOT NULL THEN
    IF NOT EXISTS(SELECT 1 FROM public.product_categories WHERE id=p_parent_id AND is_active=true) THEN
      RAISE EXCEPTION 'Active parent category not found';
    END IF;
    WITH RECURSIVE subtree(id) AS (
      SELECT p_id UNION ALL
      SELECT c.id FROM public.product_categories c JOIN subtree s ON c.parent_id=s.id
    )
    SELECT EXISTS(SELECT 1 FROM subtree WHERE id=p_parent_id) INTO v_would_cycle;
    IF v_would_cycle THEN
      RAISE EXCEPTION 'A category cannot be moved beneath itself or one of its descendants'
        USING ERRCODE='23514';
    END IF;
  END IF;
  UPDATE public.product_categories
  SET name=pg_catalog.btrim(p_name),slug=p_slug,parent_id=p_parent_id,
      image_url=NULLIF(pg_catalog.btrim(COALESCE(p_image_url,'')), ''),
      sort_order=COALESCE(p_sort_order,0),is_active=COALESCE(p_is_active,true),
      deleted_at=CASE WHEN COALESCE(p_is_active,true) THEN NULL ELSE deleted_at END,
      deleted_by=CASE WHEN COALESCE(p_is_active,true) THEN NULL ELSE deleted_by END
  WHERE id=p_id RETURNING * INTO v_category;

  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_update','product_category',v_category.id::text,
    'Admin updated product category',
    jsonb_build_object('name',v_category.name,'slug',v_category.slug,
      'parent_id',v_category.parent_id,'is_active',v_category.is_active),'success');
  RETURN jsonb_build_object('success',true,'category',to_jsonb(v_category));
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_categories()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  RETURN (
    SELECT jsonb_build_object('categories',
      COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.sort_order,c.created_at),'[]'::jsonb))
    FROM public.product_categories c
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_category(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_category FROM public.product_categories WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF EXISTS(SELECT 1 FROM public.product_categories WHERE parent_id=p_id) THEN
    RAISE EXCEPTION 'Move or remove child categories before deleting this category';
  END IF;
  UPDATE public.product_categories
  SET is_active=false,deleted_at=pg_catalog.now(),deleted_by=auth.uid()
  WHERE id=p_id RETURNING * INTO v_category;
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_soft_delete','product_category',p_id::text,
    'Admin soft-deleted product category',
    jsonb_build_object('name',v_category.name,'slug',v_category.slug),'success');
  RETURN jsonb_build_object('success',true,'category',to_jsonb(v_category));
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_permanently_delete_category(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_category FROM public.product_categories WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF EXISTS(SELECT 1 FROM public.product_categories WHERE parent_id=p_id) THEN
    RAISE EXCEPTION 'Move or remove child categories before permanently deleting this category';
  END IF;
  DELETE FROM public.product_categories WHERE id=p_id;
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_permanent_delete','product_category',p_id::text,
    'Admin permanently deleted product category',
    jsonb_build_object('name',v_category.name,'slug',v_category.slug),'success');
  RETURN jsonb_build_object('success',true,'category_id',p_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_create_category(text,text,uuid,text,integer,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_update_category(uuid,text,text,uuid,text,integer,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_list_categories() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_delete_category(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_permanently_delete_category(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_create_category(text,text,uuid,text,integer,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_category(uuid,text,text,uuid,text,integer,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_categories() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_category(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_permanently_delete_category(uuid) TO authenticated;
