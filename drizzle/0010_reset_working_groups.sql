-- Preserve encrypted group records and membership lists before clearing the old list.
INSERT OR IGNORE INTO auronet_settings (key,value)
SELECT 'groups-reset:2026-11-26',json_object(
 'groups',json((SELECT json_group_array(json_object('id',id,'owner_member_id',owner_member_id,'owner_actor',owner_actor,'name_key',name_key,'payload',payload,'version',version,'created_at',created_at,'updated_at',updated_at)) FROM auronet_groups)),
 'memberships',json((SELECT json_group_array(json_object('id',id,'groups',json(groups_json))) FROM auronet_members)),
 'archivedAt',CAST(strftime('%s','now') AS INTEGER)*1000
);
--> statement-breakpoint
DELETE FROM auronet_groups WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each((SELECT value FROM auronet_settings WHERE key='groups-reset:2026-11-26'),'$.groups'));
--> statement-breakpoint
-- Remove only the old membership IDs, so rerunning cannot clear newly created groups.
UPDATE auronet_members SET groups_json=(SELECT json_group_array(current.value) FROM json_each(auronet_members.groups_json) AS current WHERE current.value NOT IN (SELECT old.value FROM json_each((SELECT value FROM auronet_settings WHERE key='groups-reset:2026-11-26'),'$.memberships') AS member,json_each(member.value,'$.groups') AS old)),version=version+1,updated_at=CAST(strftime('%s','now') AS INTEGER)*1000
WHERE EXISTS (SELECT 1 FROM json_each(auronet_members.groups_json) AS current WHERE current.value IN (SELECT old.value FROM json_each((SELECT value FROM auronet_settings WHERE key='groups-reset:2026-11-26'),'$.memberships') AS member,json_each(member.value,'$.groups') AS old));
