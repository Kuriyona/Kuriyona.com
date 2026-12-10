CREATE TABLE `status_health_days` (
	`platform` text NOT NULL,
	`device_name` text NOT NULL,
	`date` text NOT NULL,
	`steps` integer,
	`heart_rate` text,
	`sleep` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT `status_health_days_pk` PRIMARY KEY(`platform`, `device_name`, `date`)
);
