CREATE TABLE "auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"refresh_hash" text NOT NULL,
	"previous_hash" text,
	"rotated_at" bigint NOT NULL,
	"client" text NOT NULL,
	"created_at" bigint NOT NULL,
	"last_used_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"facet" text NOT NULL,
	"key" text NOT NULL,
	"names" jsonb NOT NULL,
	"household_id" text,
	"sort_order" integer NOT NULL,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "cook_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_id" text NOT NULL,
	"version_id" text NOT NULL,
	"user_id" text NOT NULL,
	"household_id" text,
	"started_at" bigint,
	"finished_at" bigint NOT NULL,
	"active_seconds" integer,
	"servings" double precision NOT NULL,
	"deviations" jsonb NOT NULL,
	"rating_overall" integer,
	"rating_taste" integer,
	"effort" text,
	"result" text,
	"cook_again" text,
	"notes" text NOT NULL,
	"resulting_version_id" text
);
--> statement-breakpoint
CREATE TABLE "household_members" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"display_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "households" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"name" text NOT NULL,
	"hidden_category_keys" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"base_key" text,
	"names" jsonb NOT NULL,
	"aisle" text NOT NULL,
	"density_g_per_ml" double precision,
	"piece_weight_g" double precision,
	"flags" jsonb NOT NULL,
	"perishability" text NOT NULL,
	"default_unit" text
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"household_id" text,
	"created_by_user_id" text NOT NULL,
	"max_uses" integer NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint
);
--> statement-breakpoint
CREATE TABLE "libraries" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"sort_order" integer NOT NULL,
	"kind" text NOT NULL,
	"owner_user_id" text,
	"household_id" text,
	"collection_key" text,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "meal_plan_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"date" text NOT NULL,
	"slot" text NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_id" text,
	"version_id" text,
	"recipe_title" text NOT NULL,
	"servings" double precision NOT NULL,
	"taster_ids" jsonb NOT NULL,
	"note" text NOT NULL,
	"is_leftover_meal" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"owner_user_id" text,
	"recipe_id" text,
	"kind" text NOT NULL,
	"width" integer,
	"height" integer,
	"blurhash" text,
	"taken_at" bigint,
	"uploaded_at" bigint,
	"copied_from_media_id" text
);
--> statement-breakpoint
CREATE TABLE "media_files" (
	"media_id" text PRIMARY KEY NOT NULL,
	"file_key" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pantry_items" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"ingredient_id" text,
	"text" text NOT NULL,
	"quantity" double precision,
	"unit" text,
	"location" text NOT NULL,
	"expires_on" text,
	"opened_on" text
);
--> statement-breakpoint
CREATE TABLE "recipe_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"category_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_media" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"media_id" text NOT NULL,
	"sort_order" integer NOT NULL,
	"role" text NOT NULL,
	"caption" text,
	"variant_id" text,
	"version_id" text
);
--> statement-breakpoint
CREATE TABLE "recipe_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"version_id" text NOT NULL,
	"language" jsonb NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"notes" text NOT NULL,
	"yield_text" text,
	"groups" jsonb NOT NULL,
	"ingredients" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"origin" text NOT NULL,
	"ai_model" text,
	"translated_from_language" jsonb NOT NULL,
	"created_by_user_id" text
);
--> statement-breakpoint
CREATE TABLE "recipe_variants" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"diet_tags" jsonb NOT NULL,
	"excluded_ingredients" jsonb NOT NULL,
	"forked_from_version_id" text,
	"best_version_id" text,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_id" text NOT NULL,
	"parent_version_id" text,
	"number" integer NOT NULL,
	"is_minor" boolean NOT NULL,
	"language" jsonb NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"servings" double precision NOT NULL,
	"yield_text" text,
	"difficulty" text,
	"times" jsonb NOT NULL,
	"pan" jsonb,
	"ingredient_groups" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"notes" text NOT NULL,
	"source" jsonb NOT NULL,
	"origin" text NOT NULL,
	"ai_model" text,
	"ai_task" text,
	"change_summary" jsonb NOT NULL,
	"change_note" text,
	"created_from_session_id" text,
	"created_by_user_id" text
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"library_id" text NOT NULL,
	"created_by_user_id" text,
	"title_cache" text NOT NULL,
	"original_language" jsonb NOT NULL,
	"cover_media_id" text,
	"tags" jsonb NOT NULL,
	"origin" text NOT NULL,
	"ai_model" text,
	"ai_task" text,
	"authors" jsonb NOT NULL,
	"forked_from_recipe_id" text,
	"forked_from_version_id" text,
	"default_variant_id" text,
	"collection_slug" text,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "revocations" (
	"server_rev" bigint PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"scope" text NOT NULL,
	"scope_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_media" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"session_id" text NOT NULL,
	"media_id" text NOT NULL,
	"sort_order" integer NOT NULL,
	"caption" text
);
--> statement-breakpoint
CREATE TABLE "shopping_items" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"list_id" text NOT NULL,
	"ingredient_id" text,
	"text" text NOT NULL,
	"quantity" double precision,
	"unit" text,
	"bought_quantity" double precision,
	"bought_unit" text,
	"sources" jsonb NOT NULL,
	"aisle" text NOT NULL,
	"manual" boolean NOT NULL,
	"ignore_pantry" boolean NOT NULL,
	"checked_at" bigint,
	"checked_by" text
);
--> statement-breakpoint
CREATE TABLE "shopping_lists" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"name" text NOT NULL,
	"is_main" boolean NOT NULL,
	"store_id" text,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "stores" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"name" text NOT NULL,
	"aisle_order" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_state" (
	"id" integer PRIMARY KEY NOT NULL,
	"rev" bigint NOT NULL,
	CONSTRAINT "sync_state_single_row" CHECK ("sync_state"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "taster_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"session_id" text NOT NULL,
	"taster_id" text NOT NULL,
	"verdict" text NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "tasters" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"name" text NOT NULL,
	"linked_user_id" text,
	"preferences_text" text NOT NULL,
	"diet_tags" jsonb NOT NULL,
	"avoid_ingredients" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timers" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"user_id" text NOT NULL,
	"label" text NOT NULL,
	"color_key" integer NOT NULL,
	"recipe_id" text,
	"step_id" text,
	"session_id" text,
	"duration_sec" integer NOT NULL,
	"range_min_sec" integer,
	"state" text NOT NULL,
	"started_at" bigint NOT NULL,
	"ends_at" bigint,
	"remaining_sec_when_paused" integer
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"user_id" text NOT NULL,
	"recipe_languages" jsonb NOT NULL,
	"units" text NOT NULL,
	"oven_mode" text NOT NULL,
	"default_library_id" text,
	"active_household_id" text,
	"show_collection_in_all" boolean NOT NULL,
	"burners" integer NOT NULL,
	"ovens" integer NOT NULL,
	"cooks" integer NOT NULL,
	"timer_sound" text NOT NULL,
	"purchases_to_pantry" boolean NOT NULL,
	"disabled_ai_features" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text,
	"password_hash" text,
	"display_name" text NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"sync_epoch" integer DEFAULT 1 NOT NULL,
	"created_at" bigint NOT NULL,
	"disabled_at" bigint
);
--> statement-breakpoint
CREATE TABLE "variant_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_id" text NOT NULL,
	"language" jsonb NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"origin" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "version_nutrition" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"recipe_id" text NOT NULL,
	"version_id" text NOT NULL,
	"kcal" double precision NOT NULL,
	"protein_g" double precision NOT NULL,
	"carbs_g" double precision NOT NULL,
	"fat_g" double precision NOT NULL,
	"fiber_g" double precision NOT NULL,
	"assumptions" jsonb NOT NULL,
	"origin" text NOT NULL,
	"ai_model" text
);
--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cook_sessions" ADD CONSTRAINT "cook_sessions_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cook_sessions" ADD CONSTRAINT "cook_sessions_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."recipe_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cook_sessions" ADD CONSTRAINT "cook_sessions_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pantry_items" ADD CONSTRAINT "pantry_items_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_categories" ADD CONSTRAINT "recipe_categories_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_categories" ADD CONSTRAINT "recipe_categories_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_media" ADD CONSTRAINT "recipe_media_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_media" ADD CONSTRAINT "recipe_media_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_translations" ADD CONSTRAINT "recipe_translations_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_translations" ADD CONSTRAINT "recipe_translations_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_variants" ADD CONSTRAINT "recipe_variants_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."recipe_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_library_id_fk" FOREIGN KEY ("library_id") REFERENCES "public"."libraries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_media" ADD CONSTRAINT "session_media_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_media" ADD CONSTRAINT "session_media_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."cook_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_media" ADD CONSTRAINT "session_media_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_list_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."shopping_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_lists" ADD CONSTRAINT "shopping_lists_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taster_feedback" ADD CONSTRAINT "taster_feedback_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taster_feedback" ADD CONSTRAINT "taster_feedback_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."cook_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taster_feedback" ADD CONSTRAINT "taster_feedback_taster_id_fk" FOREIGN KEY ("taster_id") REFERENCES "public"."tasters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasters" ADD CONSTRAINT "tasters_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_translations" ADD CONSTRAINT "variant_translations_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_translations" ADD CONSTRAINT "variant_translations_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."recipe_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_nutrition" ADD CONSTRAINT "version_nutrition_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "version_nutrition" ADD CONSTRAINT "version_nutrition_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."recipe_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_sessions_user" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_refresh" ON "auth_sessions" USING btree ("refresh_hash");--> statement-breakpoint
CREATE INDEX "auth_sessions_previous" ON "auth_sessions" USING btree ("previous_hash");--> statement-breakpoint
CREATE INDEX "categories_server_rev" ON "categories" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "categories_household_id" ON "categories" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "cook_sessions_server_rev" ON "cook_sessions" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "cook_sessions_recipe_id" ON "cook_sessions" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "cook_sessions_version_id" ON "cook_sessions" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "cook_sessions_user_id" ON "cook_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "household_members_server_rev" ON "household_members" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "household_members_household_id" ON "household_members" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "household_members_user_id" ON "household_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "households_server_rev" ON "households" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "ingredients_server_rev" ON "ingredients" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "ingredients_household_id" ON "ingredients" USING btree ("household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invites_code" ON "invites" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "libraries_server_rev" ON "libraries" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "libraries_owner_user_id" ON "libraries" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "libraries_household_id" ON "libraries" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "meal_plan_entries_server_rev" ON "meal_plan_entries" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "meal_plan_entries_household_id_date" ON "meal_plan_entries" USING btree ("household_id","date");--> statement-breakpoint
CREATE INDEX "media_server_rev" ON "media" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "media_recipe_id" ON "media" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "media_owner_user_id" ON "media" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "media_files_key" ON "media_files" USING btree ("file_key");--> statement-breakpoint
CREATE INDEX "pantry_items_server_rev" ON "pantry_items" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "pantry_items_household_id" ON "pantry_items" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "recipe_categories_server_rev" ON "recipe_categories" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipe_categories_recipe_id" ON "recipe_categories" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_categories_category_id" ON "recipe_categories" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "recipe_media_server_rev" ON "recipe_media" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipe_media_recipe_id" ON "recipe_media" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_media_media_id" ON "recipe_media" USING btree ("media_id");--> statement-breakpoint
CREATE INDEX "recipe_translations_server_rev" ON "recipe_translations" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipe_translations_recipe_id" ON "recipe_translations" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_translations_version_id" ON "recipe_translations" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "recipe_variants_server_rev" ON "recipe_variants" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipe_variants_recipe_id" ON "recipe_variants" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_versions_server_rev" ON "recipe_versions" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipe_versions_recipe_id" ON "recipe_versions" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_versions_variant_id" ON "recipe_versions" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "recipes_server_rev" ON "recipes" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "recipes_library_id" ON "recipes" USING btree ("library_id");--> statement-breakpoint
CREATE INDEX "revocations_user" ON "revocations" USING btree ("user_id","server_rev");--> statement-breakpoint
CREATE INDEX "session_media_server_rev" ON "session_media" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "session_media_recipe_id" ON "session_media" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "session_media_session_id" ON "session_media" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "shopping_items_server_rev" ON "shopping_items" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "shopping_items_household_id" ON "shopping_items" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "shopping_items_list_id" ON "shopping_items" USING btree ("list_id");--> statement-breakpoint
CREATE INDEX "shopping_lists_server_rev" ON "shopping_lists" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "shopping_lists_household_id" ON "shopping_lists" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "stores_server_rev" ON "stores" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "stores_household_id" ON "stores" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "taster_feedback_server_rev" ON "taster_feedback" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "taster_feedback_recipe_id" ON "taster_feedback" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "taster_feedback_session_id" ON "taster_feedback" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "taster_feedback_taster_id" ON "taster_feedback" USING btree ("taster_id");--> statement-breakpoint
CREATE INDEX "tasters_server_rev" ON "tasters" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "tasters_household_id" ON "tasters" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "timers_server_rev" ON "timers" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "timers_user_id" ON "timers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_settings_server_rev" ON "user_settings" USING btree ("server_rev");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "variant_translations_server_rev" ON "variant_translations" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "variant_translations_recipe_id" ON "variant_translations" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "variant_translations_variant_id" ON "variant_translations" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "version_nutrition_server_rev" ON "version_nutrition" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "version_nutrition_recipe_id" ON "version_nutrition" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "version_nutrition_version_id" ON "version_nutrition" USING btree ("version_id");