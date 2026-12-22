CREATE TABLE `menus` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text,
	`collection_key` text NOT NULL,
	`slug` text NOT NULL,
	`texts` text NOT NULL,
	`serve_at` text NOT NULL,
	`servings` real NOT NULL,
	`courses` text NOT NULL
);
