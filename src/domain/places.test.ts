import { describe, expect, it } from "vitest";
import fixture from "../../seed/places.json";
import { KNOWN_PLACES, findKnownArea, findKnownPlaceByAlias } from "./places.ts";

describe("places directory (seed/places.json)", () => {
  it("keeps the code registry and the seed fixture in sync", () => {
    const fixtureIds = fixture.places.map((place) => place.placeId).sort();
    const codeIds = KNOWN_PLACES.map((place) => place.placeId).sort();
    expect(fixtureIds).toEqual(codeIds);
    for (const place of KNOWN_PLACES) {
      const row = fixture.places.find((item) => item.placeId === place.placeId);
      expect(row?.name).toBe(place.name);
      expect(row?.coordinates).toBeNull();
    }
  });

  it("never stores invented coordinates", () => {
    for (const place of KNOWN_PLACES) {
      expect(place.coordinates).toBeNull();
    }
  });

  it("resolves aliases deterministically and does not match partial words", () => {
    expect(findKnownPlaceByAlias("dekat ub")?.placeId).toBe("universitas-brawijaya");
    expect(findKnownPlaceByAlias("dekat um")?.placeId).toBe("universitas-negeri-malang");
    expect(findKnownPlaceByAlias("kampus misterius")).toBeNull();
    // "rumah" must not match the "um" alias.
    expect(findKnownPlaceByAlias("rumah dekat sini")).toBeNull();
  });

  it("resolves known Malang areas", () => {
    expect(findKnownArea("di Lowokwaru")?.label).toBe("Lowokwaru");
    expect(findKnownArea("klojen")?.label).toBe("Klojen");
    expect(findKnownArea("Jakarta")).toBeNull();
  });
});
