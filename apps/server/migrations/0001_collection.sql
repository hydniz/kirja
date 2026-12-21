CREATE TABLE "collection_files" (
	"collection_key" text NOT NULL,
	"slug" text NOT NULL,
	"hash" text,
	"image_hash" text NOT NULL,
	"recipe_id" text NOT NULL,
	"variant_ids" jsonb NOT NULL,
	CONSTRAINT "collection_files_collection_key_slug_pk" PRIMARY KEY("collection_key","slug")
);
