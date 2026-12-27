CREATE TABLE `cook_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`version_id` text NOT NULL,
	`language` text NOT NULL,
	`servings` real NOT NULL,
	`started_at` integer NOT NULL,
	`active_seconds` integer NOT NULL,
	`deviations` text NOT NULL,
	`checked` text NOT NULL,
	`step` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cook_drafts_user_id` ON `cook_drafts` (`user_id`);--> statement-breakpoint
CREATE INDEX `cook_drafts_recipe_id` ON `cook_drafts` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `meal_wishes` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`recipe_title` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meal_wishes_household_id` ON `meal_wishes` (`household_id`);--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `note` text;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `store_id` text;