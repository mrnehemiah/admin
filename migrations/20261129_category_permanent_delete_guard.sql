CREATE OR REPLACE FUNCTION public.admin_permanently_delete_category(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_category public.product_categories%rowtype;
BEGIN
  IF auth.uid() IS NULL OR NOT public.zune_is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_category FROM public.product_categories WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF v_category.is_active THEN RAISE EXCEPTION 'Soft-delete the category before permanently deleting it'; END IF;
  IF EXISTS(SELECT 1 FROM public.product_categories WHERE parent_id=p_id) THEN
    RAISE EXCEPTION 'Permanently delete child categories before permanently deleting this category';
  END IF;
  DELETE FROM public.product_categories WHERE id=p_id;
  INSERT INTO public.admin_activity_logs(actor_id,action,target_type,target_id,reason,details,result)
  VALUES(auth.uid(),'category_permanent_delete','product_category',p_id::text,
    'Admin permanently deleted a previously soft-deleted product category',
    jsonb_build_object('name',v_category.name,'slug',v_category.slug),'success');
  RETURN jsonb_build_object('success',true,'category_id',p_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_permanently_delete_category(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_permanently_delete_category(uuid) TO authenticated;
