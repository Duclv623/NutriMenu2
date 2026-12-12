ALTER TABLE user_profiles ADD COLUMN weight_pace varchar(12) NOT NULL DEFAULT 'MODERATE'
    CHECK (weight_pace IN ('GRADUAL', 'MODERATE', 'STRONG'));
