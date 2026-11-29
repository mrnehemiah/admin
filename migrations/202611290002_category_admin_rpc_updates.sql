-- Final Admin RPC contract for category hierarchy management.
-- Apply after 202611290001_categories_hierarchy_and_product_sync.sql.
DROP FUNCTION IF EXISTS public.admin_delete_category(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_category(uuid,text);
DROP FUNCTION IF EXISTS public.admin_permanently_delete_category(uuid);
DROP FUNCTION IF EXISTS public.admin_permanently_delete_category(uuid,text);

CREATE FUNCTION public.admin_delete_category(p_id uuid,p_reason text DEFAULT NULL)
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
    COALESCE(NULLIF(pg_catalog.btrim(p_reason),''),'Admin soft-deleted product category'),
    jsonb_build_object('name',v_category.name,'slug',v_category.slug),'success');
  RETURN jsonb_build_object('success',true,'category',to_jsonb(v_category));
END;
$function$;

CREATE FUNCTION public.admin_permanently_delete_category(p_id uuid,p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_category FROM public.product_categories WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF v_category.is_active THEN
    RAISE EXCEPTION 'Soft-delete the category before permanently deleting it';
  END IF;
  IF EXISTS(SELECT 1 FROM public.product_categories WHERE parent_id=p_id) THEN
    RAISE EXCEPTION 'Permanently delete child categories before permanently deleting this category';
  END IF;
  DELETE FROM public.product_categories WHERE id=p_id;
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_permanent_delete','product_category',p_id::text,
    COALESCE(NULLIF(pg_catalog.btrim(p_reason),''),'Admin permanently deleted a previously soft-deleted product category'),
    jsonb_build_object('name',v_category.name,'slug',v_category.slug),'success');
  RETURN jsonb_build_object('success',true,'category_id',p_id);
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
    WITH RECURSIVE category_descendants(ancestor_id,descendant_id) AS (
      SELECT c.id,c.id FROM public.product_categories c
      UNION ALL
      SELECT d.ancestor_id,child.id
      FROM category_descendants d
      JOIN public.product_categories child ON child.parent_id=d.descendant_id
    ),
    counts AS (
      SELECT d.ancestor_id,pg_catalog.count(p.id)::integer AS product_count
      FROM category_descendants d
      LEFT JOIN public.products p ON p.category_id=d.descendant_id
      GROUP BY d.ancestor_id
    )
    SELECT jsonb_build_object('categories',COALESCE(
      jsonb_agg(to_jsonb(c)||jsonb_build_object('product_count',COALESCE(counts.product_count,0))
        ORDER BY c.sort_order,c.name),'[]'::jsonb))
    FROM public.product_categories c
    LEFT JOIN counts ON counts.ancestor_id=c.id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_delete_category(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_permanently_delete_category(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_list_categories() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_category(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_permanently_delete_category(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_categories() TO authenticated;
