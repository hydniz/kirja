CREATE TABLE `bookmarks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bookmarks_user_id` ON `bookmarks` (`user_id`);--> statement-breakpoint
ALTER TABLE `user_settings` ADD `nutrient_hints` integer;