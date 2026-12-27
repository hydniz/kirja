CREATE TABLE "cook_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"user_id" text NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_id" text NOT NULL,
	"version_id" text NOT NULL,
	"language" text NOT NULL,
	"servings" double precision NOT NULL,
	"started_at" bigint NOT NULL,
	"active_seconds" integer NOT NULL,
	"deviations" jsonb NOT NULL,
	"checked" jsonb NOT NULL,
	"step" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal_wishes" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text NOT NULL,
	"user_id" text NOT NULL,
	"recipe_id" text NOT NULL,
	"recipe_title" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "store_id" text;--> statement-breakpoint
ALTER TABLE "meal_wishes" ADD CONSTRAINT "meal_wishes_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cook_drafts_server_rev" ON "cook_drafts" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "cook_drafts_user_id" ON "cook_drafts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "cook_drafts_recipe_id" ON "cook_drafts" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "meal_wishes_server_rev" ON "meal_wishes" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "meal_wishes_household_id" ON "meal_wishes" USING btree ("household_id");