import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Testimonial } from "../validators/testimonialsValidator.ts";

const testimonialSelect = {
  id: true,
  testimonial: true,
  owner: { select: { id: true, name: true, avatar: true } },
} satisfies Prisma.TestimonialSelect;

export const getTestimonials = (): Promise<Testimonial[]> =>
  prisma.testimonial.findMany({
    select: testimonialSelect,
    orderBy: { createdAt: "desc" },
  });
