CREATE TABLE auronet_groups (
 id TEXT PRIMARY KEY,
 owner_member_id TEXT NOT NULL REFERENCES auronet_members(id),
 owner_actor TEXT NOT NULL,
 name_key TEXT NOT NULL UNIQUE,
 payload TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER auronet_group_first_member AFTER INSERT ON auronet_groups BEGIN
 SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM auronet_members WHERE id=NEW.owner_member_id AND status='Approved' AND json_array_length(groups_json)<20) THEN RAISE(ABORT,'group_membership_limit') END;
 UPDATE auronet_members SET groups_json=json_insert(groups_json,'$[#]',NEW.id),version=version+1,updated_at=NEW.created_at WHERE id=NEW.owner_member_id;
END;
