ALTER TABLE "fault_images" ADD COLUMN "klein_url" text;--> statement-breakpoint
ALTER TABLE "fault_images" ADD COLUMN "mittel_url" text;--> statement-breakpoint
ALTER TABLE "machines" ADD COLUMN "foto_klein_url" text;--> statement-breakpoint
ALTER TABLE "machines" ADD COLUMN "foto_mittel_url" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "image_klein" text;