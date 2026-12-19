-- Rotation de l'image dans la mosaïque du planétarium, en degrés.
-- 0 = nord en haut, valeur positive = rotation horaire.
ALTER TABLE pictures ADD COLUMN IF NOT EXISTS sky_rotation numeric;
