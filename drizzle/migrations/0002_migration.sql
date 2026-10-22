CREATE TABLE public.video_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  buyer_name text NOT NULL,
  buyer_phone text NOT NULL,
  book_id uuid REFERENCES public.books(id) ON DELETE SET NULL,
  book_title text,
  status text NOT NULL DEFAULT 'ringing',
  created_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  ended_at timestamptz
);

GRANT SELECT, UPDATE, DELETE ON public.video_calls TO authenticated;
GRANT ALL ON public.video_calls TO service_role;

ALTER TABLE public.video_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view video calls" ON public.video_calls
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update video calls" ON public.video_calls
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete video calls" ON public.video_calls
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX video_calls_created_at_idx ON public.video_calls (created_at DESC);

-- Buyer starts a call (no account needed). Returns the call id and the secret room token.
CREATE OR REPLACE FUNCTION public.request_video_call(_name text, _phone text, _book_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := btrim(coalesce(_name, ''));
  v_phone text := regexp_replace(coalesce(_phone, ''), '[^0-9+]', '', 'g');
  v_title text;
  v_row public.video_calls;
BEGIN
  IF length(v_name) < 2 OR length(v_name) > 100 THEN
    RAISE EXCEPTION 'Please enter your name';
  END IF;
  IF length(regexp_replace(v_phone, '\D', '', 'g')) < 10 OR length(v_phone) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid mobile number';
  END IF;

  -- Old unanswered calls become missed
  UPDATE public.video_calls SET status = 'missed', ended_at = now()
   WHERE status = 'ringing' AND created_at < now() - interval '60 seconds';

  IF (SELECT count(*) FROM public.video_calls
       WHERE buyer_phone = v_phone AND created_at > now() - interval '10 minutes') >= 5 THEN
    RAISE EXCEPTION 'Too many call attempts. Please try again in a few minutes or message us on WhatsApp.';
  END IF;

  IF _book_id IS NOT NULL THEN
    SELECT title INTO v_title FROM public.books WHERE id = _book_id;
  END IF;

  INSERT INTO public.video_calls (buyer_name, buyer_phone, book_id, book_title)
  VALUES (v_name, v_phone, CASE WHEN v_title IS NULL THEN NULL ELSE _book_id END, v_title)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'token', v_row.room_token);
END;
$$;

-- Buyer cancels / ends their own call; proves ownership with the secret token.
CREATE OR REPLACE FUNCTION public.end_video_call(_id uuid, _token uuid, _status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _status NOT IN ('cancelled', 'missed', 'ended') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  UPDATE public.video_calls
     SET status = CASE WHEN status = 'active' THEN 'ended' ELSE _status END,
         ended_at = now()
   WHERE id = _id AND room_token = _token AND status IN ('ringing', 'active');
END;
$$;

REVOKE ALL ON FUNCTION public.request_video_call(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.end_video_call(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_video_call(text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_video_call(uuid, uuid, text) TO anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.video_calls;