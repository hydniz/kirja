CREATE TABLE "bookmarks" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"user_id" text NOT NULL,
	"recipe_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_links" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"household_id" text NOT NULL,
	"language" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "nutrient_hints" boolean;--> statement-breakpoint
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookmarks_server_rev" ON "bookmarks" USING btree ("server_rev");--> statement-breakpoint
CREATE INDEX "bookmarks_user_id" ON "bookmarks" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_links_owner" ON "calendar_links" USING btree ("user_id","household_id");