CREATE TABLE admin_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(80) NOT NULL,
    target_id BIGINT,
    actor_id BIGINT NOT NULL,
    actor_email VARCHAR(255) NOT NULL,
    outcome VARCHAR(20) NOT NULL,
    details VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_admin_audit_created ON admin_audit_logs (created_at);
CREATE INDEX idx_admin_audit_actor ON admin_audit_logs (actor_id);
