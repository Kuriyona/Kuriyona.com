CREATE TABLE `status_apps` (
	`app` text PRIMARY KEY,
	`alias` text,
	`enabled` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `status_devices` (
	`platform` text NOT NULL,
	`device_name` text NOT NULL,
	`custom_name` text,
	`client_version` text,
	`last_seen_at` integer NOT NULL,
	`battery_percent` integer,
	`battery_charging` integer,
	`battery_at` integer,
	`network_type` text,
	`network_at` integer,
	`media_app` text,
	`media_title` text,
	`media_artist` text,
	`media_album` text,
	`media_status` text,
	`media_at` integer,
	`cpu_pct` real,
	`mem_used_bytes` integer,
	`mem_total_bytes` integer,
	`gpu_pct` real,
	`resource_at` integer,
	CONSTRAINT `status_devices_pk` PRIMARY KEY(`platform`, `device_name`)
);
--> statement-breakpoint
CREATE TABLE `status_foreground` (
	`platform` text NOT NULL,
	`device_name` text NOT NULL,
	`app` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`title` text,
	CONSTRAINT `status_foreground_pk` PRIMARY KEY(`platform`, `device_name`, `app`, `started_at`)
);
--> statement-breakpoint
CREATE TABLE `status_screen_usage` (
	`platform` text NOT NULL,
	`device_name` text NOT NULL,
	`date` text NOT NULL,
	`screen_on_sec` integer NOT NULL,
	CONSTRAINT `status_screen_usage_pk` PRIMARY KEY(`platform`, `device_name`, `date`)
);
--> statement-breakpoint
CREATE INDEX `status_foreground_device_ended` ON `status_foreground` (`platform`,`device_name`,`ended_at`);