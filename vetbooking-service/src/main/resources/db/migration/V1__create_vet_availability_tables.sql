-- Create vet_availabilities table for recurring weekly schedule
CREATE TABLE IF NOT EXISTS vet_availabilities (
    id BIGSERIAL PRIMARY KEY,
    vet_id BIGINT NOT NULL REFERENCES vets(id) ON DELETE CASCADE,
    day_of_week VARCHAR(20) NOT NULL CHECK (day_of_week IN ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY')),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    slot_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (slot_duration_minutes >= 15 AND slot_duration_minutes <= 240),
    enabled BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT uq_vet_day_time UNIQUE (vet_id, day_of_week, start_time),
    CONSTRAINT chk_time_range CHECK (end_time > start_time)
);

CREATE INDEX idx_vet_availabilities_vet_id ON vet_availabilities(vet_id);
CREATE INDEX idx_vet_availabilities_day_enabled ON vet_availabilities(vet_id, day_of_week, enabled);

-- Create vet_availability_exceptions table for specific date exceptions
CREATE TABLE IF NOT EXISTS vet_availability_exceptions (
    id BIGSERIAL PRIMARY KEY,
    vet_id BIGINT NOT NULL REFERENCES vets(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('CLOSED', 'CUSTOM_HOURS')),
    custom_start_time TIME,
    custom_end_time TIME,
    reason TEXT,
    CONSTRAINT uq_vet_exception_date UNIQUE (vet_id, date)
);

CREATE INDEX idx_vet_exceptions_vet_date ON vet_availability_exceptions(vet_id, date);

-- Comments for documentation
COMMENT ON TABLE vet_availabilities IS 'Recurring weekly availability schedule for veterinarians';
COMMENT ON TABLE vet_availability_exceptions IS 'Date-specific exceptions to the regular availability (closures, special hours)';
COMMENT ON COLUMN vet_availabilities.slot_duration_minutes IS 'Duration of each consultation slot in minutes (e.g., 30, 60)';
COMMENT ON COLUMN vet_availability_exceptions.type IS 'CLOSED = unavailable all day, CUSTOM_HOURS = special hours for that date';
