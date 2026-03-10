-- ========================================
-- SAFEHOOD - DATABASE SCHEMA
-- Community Safety & Incident Reporter
-- ========================================

-- Drop existing tables if migrating from pet-finder
DROP TABLE IF EXISTS pet_sightings CASCADE;
DROP TABLE IF EXISTS missing_pets CASCADE;
DROP TABLE IF EXISTS pets CASCADE;

-- ========================================
-- REPORTS TABLE
-- ========================================
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL CHECK (type IN ('hazard', 'incident')),
  category VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  severity VARCHAR(50) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  location_text VARCHAR(255) NOT NULL,
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  photo_url TEXT,
  status VARCHAR(50) DEFAULT 'reported' CHECK (status IN ('reported', 'in_progress', 'resolved')),
  upvotes INT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX reports_reporter_id_idx ON reports(reporter_id);
CREATE INDEX reports_type_idx ON reports(type);
CREATE INDEX reports_status_idx ON reports(status);
CREATE INDEX reports_severity_idx ON reports(severity);
CREATE INDEX reports_category_idx ON reports(category);
CREATE INDEX reports_location_idx ON reports(location_text);
CREATE INDEX reports_created_at_idx ON reports(created_at DESC);

ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view all reports"
  ON reports FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create reports"
  ON reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Users can update their own reports"
  ON reports FOR UPDATE
  USING (auth.uid() = reporter_id);

CREATE POLICY "Users can delete their own reports"
  ON reports FOR DELETE
  USING (auth.uid() = reporter_id);

-- ========================================
-- REPORT UPDATES TABLE
-- ========================================
CREATE TABLE report_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reporter_name VARCHAR(255) NOT NULL,
  reporter_phone VARCHAR(20),
  description TEXT NOT NULL,
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  photo_url TEXT,
  update_type VARCHAR(50) DEFAULT 'info' CHECK (update_type IN ('info', 'confirmation', 'resolved')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX report_updates_report_id_idx ON report_updates(report_id);
CREATE INDEX report_updates_date_idx ON report_updates(created_at DESC);

ALTER TABLE report_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view updates"
  ON report_updates FOR SELECT
  USING (true);

CREATE POLICY "Anyone can add updates"
  ON report_updates FOR INSERT
  WITH CHECK (true);

-- ========================================
-- UPVOTES TABLE (prevent duplicate votes)
-- ========================================
CREATE TABLE report_upvotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(report_id, user_id)
);

ALTER TABLE report_upvotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view upvotes"
  ON report_upvotes FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can upvote"
  ON report_upvotes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can remove their upvote"
  ON report_upvotes FOR DELETE
  USING (auth.uid() = user_id);
