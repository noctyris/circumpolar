-- Indique que l'image source est en miroir est/ouest par rapport au ciel.
-- Le planétarium la retourne horizontalement avant la rotation sky_rotation.
ALTER TABLE pictures ADD COLUMN IF NOT EXISTS sky_mirrored boolean NOT NULL DEFAULT false;
