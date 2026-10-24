ALTER TABLE public.video_calls ADD COLUMN call_type text NOT NULL DEFAULT 'video';
ALTER TABLE public.video_calls ADD CONSTRAINT video_calls_call_type_check CHECK (call_type IN ('video', 'voice'));

DROP FUNCTION IF EXISTS public.request_video_call(text, text, uuid);

-- Buyer starts a video or voice call (no account needed). Returns the call id and the secret room token.
CREATE OR REPLACE FUNCTION public.request_video_call(_name text, _phone text, _book_id uuid DEFAULT NULL, _call_type text DEFAULT 'video')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := btrim(coalesce(_name, ''));
  v_phone text := regexp_replace(coalesce(_phone, ''), '[^0-9+]', '', 'g');
  v_type text := CASE WHEN _call_type = 'voice' THEN 'voice' ELSE 'video' END;
  v_title text;
  v_row public.video_calls;
BEGIN
  IF length(v_name) < 2 OR length(v_name) > 100 THEN
    RAISE EXCEPTION 'Please enter your name';
  END IF;
  IF length(regexp_replace(v_phone, '\D', '', 'g')) < 10 OR length(v_phone) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid mobile number';
  END IF;

  UPDATE public.video_calls SET status = 'missed', ended_at = now()
   WHERE status = 'ringing' AND created_at < now() - interval '60 seconds';

  IF (SELECT count(*) FROM public.video_calls
       WHERE buyer_phone = v_phone AND created_at > now() - interval '10 minutes') >= 5 THEN
    RAISE EXCEPTION 'Too many call attempts. Please try again in a few minutes or message us on WhatsApp.';
  END IF;

  IF _book_id IS NOT NULL THEN
    SELECT title INTO v_title FROM public.books WHERE id = _book_id;
  END IF;

  INSERT INTO public.video_calls (buyer_name, buyer_phone, book_id, book_title, call_type)
  VALUES (v_name, v_phone, CASE WHEN v_title IS NULL THEN NULL ELSE _book_id END, v_title, v_type)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'token', v_row.room_token);
END;
$$;

REVOKE ALL ON FUNCTION public.request_video_call(text, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_video_call(text, text, uuid, text) TO anon, authenticated;