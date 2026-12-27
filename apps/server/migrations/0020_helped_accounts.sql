CREATE TABLE "helped_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"helper_id" text NOT NULL,
	"display" jsonb NOT NULL,
	"code_hash" text,
	"expires_at" bigint
);
--> statement-breakpoint
ALTER TABLE "helped_accounts" ADD CONSTRAINT "helped_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "helped_accounts" ADD CONSTRAINT "helped_accounts_helper_id_users_id_fk" FOREIGN KEY ("helper_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "helped_accounts_code" ON "helped_accounts" USING btree ("code_hash");