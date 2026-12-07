-- RM15 : journal d'audit centralise des actions sensibles des services metier (recu via le bus).
CREATE TABLE service_audit_events (
    id BIGSERIAL PRIMARY KEY,
    event_id VARCHAR(160) NOT NULL,
    service VARCHAR(80) NOT NULL,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(80) NOT NULL,
    target_id BIGINT,
    actor_id BIGINT,
    actor_email VARCHAR(255),
    details VARCHAR(1000),
    occurred_at TIMESTAMPTZ NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_service_audit_event_id UNIQUE (event_id)
);

CREATE INDEX idx_service_audit_occurred ON service_audit_events (occurred_at);
