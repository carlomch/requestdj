-- 1. Tabla de Canciones
CREATE TABLE songs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  genre TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE UNIQUE INDEX unique_song ON songs (LOWER(title), LOWER(artist), genre);

-- 2. Tabla de Pedidos
CREATE TABLE requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  song_id UUID REFERENCES songs(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'played', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Tabla de Sugerencias
CREATE TABLE missing_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Seguridad (RLS)
ALTER TABLE songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE missing_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read songs" ON songs FOR SELECT USING (true);
CREATE POLICY "Public insert songs" ON songs FOR INSERT WITH CHECK (true);
CREATE POLICY "Public delete songs" ON songs FOR DELETE USING (true);

CREATE POLICY "Public read requests" ON requests FOR SELECT USING (true);
CREATE POLICY "Public insert requests" ON requests FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update requests" ON requests FOR UPDATE USING (true);
CREATE POLICY "Public delete requests" ON requests FOR DELETE USING (true);

CREATE POLICY "Public read missing" ON missing_requests FOR SELECT USING (true);
CREATE POLICY "Public insert missing" ON missing_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "Public delete missing" ON missing_requests FOR DELETE USING (true);

-- 5. Tiempo real
ALTER PUBLICATION supabase_realtime ADD TABLE requests;
ALTER PUBLICATION supabase_realtime ADD TABLE missing_requests;