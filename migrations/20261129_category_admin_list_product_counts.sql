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
REVOKE ALL ON FUNCTION public.admin_list_categories() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_list_categories() TO authenticated;
