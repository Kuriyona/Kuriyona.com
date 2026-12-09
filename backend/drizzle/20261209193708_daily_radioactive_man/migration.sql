CREATE TABLE `status_app_usage` (
	`platform` text NOT NULL,
	`device_name` text NOT NULL,
	`app` text NOT NULL,
	`last_used_at` integer NOT NULL,
	CONSTRAINT `status_app_usage_pk` PRIMARY KEY(`platform`, `device_name`, `app`)
);
--> statement-breakpoint
DROP INDEX IF EXISTS `status_foreground_device_ended`;--> statement-breakpoint
CREATE INDEX `status_app_usage_device_last_used` ON `status_app_usage` (`platform`,`device_name`,`last_used_at`);--> statement-breakpoint
DROP TABLE `status_foreground`;