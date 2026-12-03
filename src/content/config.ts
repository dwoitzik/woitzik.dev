import { defineCollection, z } from "astro:content";

const blog = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    // Optional shorter <title> for search results when the on-page headline
    // runs past the ~60 characters Google shows. The H1 keeps `title`.
    seoTitle: z.string().max(65).optional(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    draft: z.boolean().optional(),
    pinned: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
    // Existing posts carry no lang at all, so default to English rather than
    // requiring the field on all 70 of them. German translations opt in with
    // `lang: de` and point translationOf at the English slug they mirror.
    lang: z.enum(["en", "de"]).default("en"),
    translationOf: z.string().optional(),
    // Incident write-ups: a short report block rendered under the H1. Every
    // field must be stated in the post body itself; this only surfaces it.
    incident: z
      .object({
        symptom: z.string(),
        cause: z.string(),
        fix: z.string(),
      })
      .optional(),
  }),
});

const certs = defineCollection({
  type: "content",
  schema: ({ image }) =>
    z.object({
      company: z.string(),
      role: z.string(),
      dateStart: z.coerce.date(),
      dateEnd: z.coerce.date().optional(),
      image: image().optional(),
      draft: z.boolean().optional(),
    }),
});

const projects = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    draft: z.boolean().optional(),
    demoURL: z.string().optional(),
    repoURL: z.string().optional(),
  }),
});

export const collections = { blog, certs, projects };
