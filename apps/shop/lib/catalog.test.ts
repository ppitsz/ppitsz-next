import { describe, expect, test } from "bun:test"

import { sectionOrder } from "./catalog"

describe("sectionOrder", () => {
  test("bundles come first on a tie, then the categories in order", () => {
    expect(sectionOrder([{ category: "merch", sortOrder: 1 }, { category: "food", sortOrder: 1 }], [{ sortOrder: 1 }])).toEqual([
      "bundles",
      "food",
      "merch",
    ])
  })

  test("a product with a lower number puts its category above the bundles", () => {
    expect(sectionOrder([{ category: "food", sortOrder: 0 }], [{ sortOrder: 1 }, { sortOrder: 2 }])).toEqual(["food", "bundles"])
  })

  test("leaves out empty sections", () => {
    expect(sectionOrder([{ category: "merch", sortOrder: 2 }], [])).toEqual(["merch"])
  })
})
