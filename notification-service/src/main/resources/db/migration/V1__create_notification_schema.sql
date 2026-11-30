CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT NOT NULL,
    event_id VARCHAR(160) NOT NULL UNIQUE,
    type VARCHAR(50) NOT NULL,
    titre VARCHAR(120) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    lu BOOLEAN NOT NULL DEFAULT FALSE,
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_lecture TIMESTAMP
);

CREATE INDEX idx_notifications_recipient_read
    ON notifications (recipient_id, lu);

CREATE TABLE notification_events (
    event_id VARCHAR(160) PRIMARY KEY,
    recipient_id BIGINT NOT NULL,
    type VARCHAR(50) NOT NULL,
    titre VARCHAR(120) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    zone VARCHAR(120),
    status VARCHAR(20) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP
);

CREATE TABLE notification_preferences (
    id BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT NOT NULL UNIQUE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    appointments_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    vaccinations_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    rescue_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    adoptions_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    pharmacy_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    zone VARCHAR(120)
);
