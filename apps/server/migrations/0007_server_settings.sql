CREATE TABLE "server_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" text,
	"registration" text,
	"check_updates" boolean DEFAULT false NOT NULL,
	CONSTRAINT "server_settings_single_row" CHECK ("server_settings"."id" = 1)
);
