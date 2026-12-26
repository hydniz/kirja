ALTER TABLE "ingredients" ADD COLUMN "packages" jsonb;--> statement-breakpoint
ALTER TABLE "pantry_items" ADD COLUMN "expires_is_guess" boolean;