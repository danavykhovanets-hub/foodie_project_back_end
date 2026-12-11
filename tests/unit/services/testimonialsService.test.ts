import { beforeEach, describe, expect, it, vi } from "vitest";

const { findManyMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: { testimonial: { findMany: findManyMock } },
}));

const { getTestimonials } = await import(
  "../../../src/services/testimonialsService.ts"
);

const dbTestimonials = [
  {
    id: "647495d0c825f1570b04182d",
    testimonial: "Foodies has transformed my cooking experience!",
    owner: { id: "64c8d958249fae54bae90bb9", name: "John Doe", avatar: null },
  },
  {
    id: "647495d0c825f1570b04182e",
    testimonial: "A must-have for any home cook!",
    owner: {
      id: "64c8d958249fae54bae90bb8",
      name: "Jane Doe",
      avatar: "https://example.com/avatar.jpg",
    },
  },
];

describe("Testimonials service: get testimonials", () => {
  beforeEach(() => {
    findManyMock.mockReset();
  });

  it("returns all testimonials with the owner's id, name and avatar", async () => {
    findManyMock.mockResolvedValue(dbTestimonials);

    const result = await getTestimonials();

    expect(result).toEqual(dbTestimonials);
  });

  it("returns an empty array when there are no testimonials", async () => {
    findManyMock.mockResolvedValue([]);

    expect(await getTestimonials()).toEqual([]);
  });

  it("selects only the fields needed for display and never the owner's email or password", async () => {
    findManyMock.mockResolvedValue([]);

    await getTestimonials();

    const [query] = findManyMock.mock.calls[0];
    expect(query.select).toEqual({
      id: true,
      testimonial: true,
      owner: { select: { id: true, name: true, avatar: true } },
    });
  });

  it("orders testimonials by newest first", async () => {
    findManyMock.mockResolvedValue([]);

    await getTestimonials();

    const [query] = findManyMock.mock.calls[0];
    expect(query.orderBy).toEqual({ createdAt: "desc" });
  });

  it("should throw 500 when the database query fails", async () => {
    findManyMock.mockRejectedValue(new Error("Database error"));

    await expect(getTestimonials()).rejects.toMatchObject({
      status: 500,
      message: "Failed to retrieve testimonials",
    });
  });
});
