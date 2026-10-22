ALTER TABLE public.video_calls ADD COLUMN scheduled_for timestamptz;
ALTER TABLE public.video_calls ADD COLUMN note text;

-- Buyer asks for a call at a later time (shop offline). No account needed.
CREATE OR REPLACE FUNCTION public.schedule_video_call(_name text, _phone text, _when timestamptz, _note text DEFAULT NULL, _book_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := btrim(coalesce(_name, ''));
  v_phone text := regexp_replace(coalesce(_phone, ''), '[^0-9+]', '', 'g');
  v_note text := left(btrim(coalesce(_note, '')), 500);
  v_title text;
  v_row public.video_calls;
BEGIN
  IF length(v_name) < 2 OR length(v_name) > 100 THEN
    RAISE EXCEPTION 'Please enter your name';
  END IF;
  IF length(regexp_replace(v_phone, '\D', '', 'g')) < 10 OR length(v_phone) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid mobile number';
  END IF;
  IF _when IS NULL OR _when < now() - interval '5 minutes' OR _when > now() + interval '60 days' THEN
    RAISE EXCEPTION 'Please pick a time in the next 60 days';
  END IF;
  IF (SELECT count(*) FROM public.video_calls
       WHERE buyer_phone = v_phone AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'Too many requests. Please message us on WhatsApp instead.';
  END IF;

  IF _book_id IS NOT NULL THEN
    SELECT title INTO v_title FROM public.books WHERE id = _book_id;
  END IF;

  INSERT INTO public.video_calls (buyer_name, buyer_phone, book_id, book_title, status, scheduled_for, note)
  VALUES (v_name, v_phone, CASE WHEN v_title IS NULL THEN NULL ELSE _book_id END, v_title, 'scheduled', _when, NULLIF(v_note, ''))
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id);
END;
$$;

REVOKE ALL ON FUNCTION public.schedule_video_call(text, text, timestamptz, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.schedule_video_call(text, text, timestamptz, text, uuid) TO anon, authenticated;