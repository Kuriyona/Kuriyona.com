ALTER TABLE `status_devices` ADD `payload` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
UPDATE `status_devices` SET `payload` = json_remove(
  json_object(
    'battery', CASE WHEN `battery_at` IS NULL THEN NULL ELSE json_object(
      'percent', `battery_percent`,
      'charging', json(CASE WHEN `battery_charging` = 1 THEN 'true' ELSE 'false' END),
      'at', `battery_at`
    ) END,
    'network', CASE WHEN `network_at` IS NULL THEN NULL ELSE json_object(
      'type', `network_type`,
      'at', `network_at`
    ) END,
    'resource', CASE WHEN `resource_at` IS NULL THEN NULL ELSE json_object(
      'cpuPct', `cpu_pct`,
      'memUsedBytes', `mem_used_bytes`,
      'memTotalBytes', `mem_total_bytes`,
      'gpuPct', `gpu_pct`,
      'at', `resource_at`
    ) END,
    'media', CASE WHEN `media_at` IS NULL OR `media_title` IS NULL THEN NULL ELSE json_object(
      'app', `media_app`,
      'title', `media_title`,
      'artist', `media_artist`,
      'album', `media_album`,
      'status', `media_status`,
      'at', `media_at`
    ) END
  ),
  CASE WHEN `battery_at` IS NULL THEN '$.battery' ELSE '$.battery_absent' END,
  CASE WHEN `network_at` IS NULL THEN '$.network' ELSE '$.network_absent' END,
  CASE WHEN `resource_at` IS NULL THEN '$.resource' ELSE '$.resource_absent' END,
  CASE WHEN `media_at` IS NULL OR `media_title` IS NULL THEN '$.media' ELSE '$.media_absent' END
);--> statement-breakpoint
UPDATE `status_devices` SET `platform` = 'android-phone' WHERE `platform` = 'android';--> statement-breakpoint
UPDATE `status_app_usage` SET `platform` = 'android-phone' WHERE `platform` = 'android';--> statement-breakpoint
UPDATE `status_screen_usage` SET `platform` = 'android-phone' WHERE `platform` = 'android';--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `battery_percent`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `battery_charging`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `battery_at`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `network_type`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `network_at`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_app`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_title`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_artist`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_album`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_status`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `media_at`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `cpu_pct`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `mem_used_bytes`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `mem_total_bytes`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `gpu_pct`;--> statement-breakpoint
ALTER TABLE `status_devices` DROP COLUMN `resource_at`;
