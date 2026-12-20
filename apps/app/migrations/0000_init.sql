CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`facet` text NOT NULL,
	`key` text NOT NULL,
	`names` text NOT NULL,
	`household_id` text,
	`sort_order` integer NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `categories_household_id` ON `categories` (`household_id`);--> statement-breakpoint
CREATE TABLE `cook_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`version_id` text NOT NULL,
	`user_id` text NOT NULL,
	`household_id` text,
	`started_at` integer,
	`finished_at` integer NOT NULL,
	`active_seconds` integer,
	`servings` real NOT NULL,
	`deviations` text NOT NULL,
	`rating_overall` integer,
	`rating_taste` integer,
	`effort` text,
	`result` text,
	`cook_again` text,
	`notes` text NOT NULL,
	`resulting_version_id` text
);
--> statement-breakpoint
CREATE INDEX `cook_sessions_recipe_id` ON `cook_sessions` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `cook_sessions_version_id` ON `cook_sessions` (`version_id`);--> statement-breakpoint
CREATE INDEX `cook_sessions_user_id` ON `cook_sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `household_members` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`display_name` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `household_members_household_id` ON `household_members` (`household_id`);--> statement-breakpoint
CREATE INDEX `household_members_user_id` ON `household_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `households` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`name` text NOT NULL,
	`hidden_category_keys` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ingredients` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`base_key` text,
	`names` text NOT NULL,
	`aisle` text NOT NULL,
	`density_g_per_ml` real,
	`piece_weight_g` real,
	`flags` text NOT NULL,
	`perishability` text NOT NULL,
	`default_unit` text
);
--> statement-breakpoint
CREATE INDEX `ingredients_household_id` ON `ingredients` (`household_id`);--> statement-breakpoint
CREATE TABLE `libraries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`sort_order` integer NOT NULL,
	`kind` text NOT NULL,
	`owner_user_id` text,
	`household_id` text,
	`collection_key` text,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `libraries_owner_user_id` ON `libraries` (`owner_user_id`);--> statement-breakpoint
CREATE INDEX `libraries_household_id` ON `libraries` (`household_id`);--> statement-breakpoint
CREATE TABLE `local_media` (
	`media_id` text PRIMARY KEY NOT NULL,
	`uri` text NOT NULL,
	`state` text NOT NULL,
	`code` text
);
--> statement-breakpoint
CREATE INDEX `local_media_state` ON `local_media` (`state`);--> statement-breakpoint
CREATE TABLE `meal_plan_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`recipe_id` text NOT NULL,
	`variant_id` text,
	`version_id` text,
	`recipe_title` text NOT NULL,
	`servings` real NOT NULL,
	`taster_ids` text NOT NULL,
	`note` text NOT NULL,
	`is_leftover_meal` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meal_plan_entries_household_id_date` ON `meal_plan_entries` (`household_id`,`date`);--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`owner_user_id` text,
	`recipe_id` text,
	`kind` text NOT NULL,
	`width` integer,
	`height` integer,
	`blurhash` text,
	`taken_at` integer,
	`uploaded_at` integer,
	`copied_from_media_id` text
);
--> statement-breakpoint
CREATE INDEX `media_recipe_id` ON `media` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `media_owner_user_id` ON `media` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity` text NOT NULL,
	`row_id` text NOT NULL,
	`hlc` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_row` ON `outbox` (`entity`,`row_id`);--> statement-breakpoint
CREATE TABLE `pantry_items` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`ingredient_id` text,
	`text` text NOT NULL,
	`quantity` real,
	`unit` text,
	`location` text NOT NULL,
	`expires_on` text,
	`opened_on` text
);
--> statement-breakpoint
CREATE INDEX `pantry_items_household_id` ON `pantry_items` (`household_id`);--> statement-breakpoint
CREATE TABLE `recipe_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`category_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `recipe_categories_recipe_id` ON `recipe_categories` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `recipe_categories_category_id` ON `recipe_categories` (`category_id`);--> statement-breakpoint
CREATE TABLE `recipe_media` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`media_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`role` text NOT NULL,
	`caption` text,
	`variant_id` text,
	`version_id` text
);
--> statement-breakpoint
CREATE INDEX `recipe_media_recipe_id` ON `recipe_media` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `recipe_media_media_id` ON `recipe_media` (`media_id`);--> statement-breakpoint
CREATE TABLE `recipe_translations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`version_id` text NOT NULL,
	`language` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`notes` text NOT NULL,
	`yield_text` text,
	`groups` text NOT NULL,
	`ingredients` text NOT NULL,
	`steps` text NOT NULL,
	`origin` text NOT NULL,
	`ai_model` text,
	`translated_from_language` text NOT NULL,
	`created_by_user_id` text
);
--> statement-breakpoint
CREATE INDEX `recipe_translations_recipe_id` ON `recipe_translations` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `recipe_translations_version_id` ON `recipe_translations` (`version_id`);--> statement-breakpoint
CREATE TABLE `recipe_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`diet_tags` text NOT NULL,
	`excluded_ingredients` text NOT NULL,
	`forked_from_version_id` text,
	`best_version_id` text,
	`sort_order` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `recipe_variants_recipe_id` ON `recipe_variants` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`parent_version_id` text,
	`number` integer NOT NULL,
	`is_minor` integer NOT NULL,
	`language` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`servings` real NOT NULL,
	`yield_text` text,
	`difficulty` text,
	`times` text NOT NULL,
	`pan` text,
	`ingredient_groups` text NOT NULL,
	`steps` text NOT NULL,
	`notes` text NOT NULL,
	`source` text NOT NULL,
	`origin` text NOT NULL,
	`ai_model` text,
	`ai_task` text,
	`change_summary` text NOT NULL,
	`change_note` text,
	`created_from_session_id` text,
	`created_by_user_id` text
);
--> statement-breakpoint
CREATE INDEX `recipe_versions_recipe_id` ON `recipe_versions` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `recipe_versions_variant_id` ON `recipe_versions` (`variant_id`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`library_id` text NOT NULL,
	`created_by_user_id` text,
	`title_cache` text NOT NULL,
	`original_language` text NOT NULL,
	`cover_media_id` text,
	`tags` text NOT NULL,
	`origin` text NOT NULL,
	`ai_model` text,
	`ai_task` text,
	`authors` text NOT NULL,
	`forked_from_recipe_id` text,
	`forked_from_version_id` text,
	`default_variant_id` text,
	`collection_slug` text,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `recipes_library_id` ON `recipes` (`library_id`);--> statement-breakpoint
CREATE TABLE `rejected_changes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity` text NOT NULL,
	`row` text NOT NULL,
	`code` text NOT NULL,
	`rejected_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `session_media` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`session_id` text NOT NULL,
	`media_id` text NOT NULL,
	`sort_order` integer NOT NULL,
	`caption` text
);
--> statement-breakpoint
CREATE INDEX `session_media_recipe_id` ON `session_media` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `session_media_session_id` ON `session_media` (`session_id`);--> statement-breakpoint
CREATE TABLE `shopping_items` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`list_id` text NOT NULL,
	`ingredient_id` text,
	`text` text NOT NULL,
	`quantity` real,
	`unit` text,
	`bought_quantity` real,
	`bought_unit` text,
	`sources` text NOT NULL,
	`aisle` text NOT NULL,
	`manual` integer NOT NULL,
	`ignore_pantry` integer NOT NULL,
	`checked_at` integer,
	`checked_by` text
);
--> statement-breakpoint
CREATE INDEX `shopping_items_household_id` ON `shopping_items` (`household_id`);--> statement-breakpoint
CREATE INDEX `shopping_items_list_id` ON `shopping_items` (`list_id`);--> statement-breakpoint
CREATE TABLE `shopping_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`is_main` integer NOT NULL,
	`store_id` text,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `shopping_lists_household_id` ON `shopping_lists` (`household_id`);--> statement-breakpoint
CREATE TABLE `stores` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`aisle_order` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stores_household_id` ON `stores` (`household_id`);--> statement-breakpoint
CREATE TABLE `taster_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`session_id` text NOT NULL,
	`taster_id` text NOT NULL,
	`verdict` text NOT NULL,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `taster_feedback_recipe_id` ON `taster_feedback` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `taster_feedback_session_id` ON `taster_feedback` (`session_id`);--> statement-breakpoint
CREATE INDEX `taster_feedback_taster_id` ON `taster_feedback` (`taster_id`);--> statement-breakpoint
CREATE TABLE `tasters` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`linked_user_id` text,
	`preferences_text` text NOT NULL,
	`diet_tags` text NOT NULL,
	`avoid_ingredients` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tasters_household_id` ON `tasters` (`household_id`);--> statement-breakpoint
CREATE TABLE `timers` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`user_id` text NOT NULL,
	`label` text NOT NULL,
	`color_key` integer NOT NULL,
	`recipe_id` text,
	`step_id` text,
	`session_id` text,
	`duration_sec` integer NOT NULL,
	`range_min_sec` integer,
	`state` text NOT NULL,
	`started_at` integer NOT NULL,
	`ends_at` integer,
	`remaining_sec_when_paused` integer
);
--> statement-breakpoint
CREATE INDEX `timers_user_id` ON `timers` (`user_id`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`user_id` text NOT NULL,
	`recipe_languages` text NOT NULL,
	`units` text NOT NULL,
	`oven_mode` text NOT NULL,
	`default_library_id` text,
	`active_household_id` text,
	`show_collection_in_all` integer NOT NULL,
	`burners` integer NOT NULL,
	`ovens` integer NOT NULL,
	`cooks` integer NOT NULL,
	`timer_sound` text NOT NULL,
	`purchases_to_pantry` integer NOT NULL,
	`disabled_ai_features` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `variant_translations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`language` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`origin` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `variant_translations_recipe_id` ON `variant_translations` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `variant_translations_variant_id` ON `variant_translations` (`variant_id`);--> statement-breakpoint
CREATE TABLE `version_nutrition` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hlc` text NOT NULL,
	`field_hlc` text,
	`deleted_at` integer,
	`server_rev` integer NOT NULL,
	`recipe_id` text NOT NULL,
	`version_id` text NOT NULL,
	`kcal` real NOT NULL,
	`protein_g` real NOT NULL,
	`carbs_g` real NOT NULL,
	`fat_g` real NOT NULL,
	`fiber_g` real NOT NULL,
	`assumptions` text NOT NULL,
	`origin` text NOT NULL,
	`ai_model` text
);
--> statement-breakpoint
CREATE INDEX `version_nutrition_recipe_id` ON `version_nutrition` (`recipe_id`);--> statement-breakpoint
CREATE INDEX `version_nutrition_version_id` ON `version_nutrition` (`version_id`);