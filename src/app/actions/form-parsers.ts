import { formList, formString, formTrimmed } from "@/lib/action-utils";

export function listingFieldsFromForm(formData: FormData) {
  return {
    title: formString(formData, "title"),
    description: formString(formData, "description"),
    addressLabel: formTrimmed(formData, "addressLabel"),
    areaName: formString(formData, "areaName"),
    placeId: formString(formData, "placeId"),
    genderPolicy: formString(formData, "genderPolicy"),
    ownerLivesOnSite: formString(formData, "ownerLivesOnSite"),
    curfewPolicy: formString(formData, "curfewPolicy"),
    curfewTime: formTrimmed(formData, "curfewTime"),
    guestPolicy: formString(formData, "guestPolicy"),
    bathroomType: formString(formData, "bathroomType"),
    amenities: formList(formData, "amenities"),
  };
}

export function roomFieldsFromForm(formData: FormData) {
  return {
    roomName: formString(formData, "roomName"),
    monthlyPrice: formString(formData, "monthlyPrice"),
    depositAmount: formString(formData, "depositAmount"),
    roomSizeM2: formTrimmed(formData, "roomSizeM2") ?? "",
    capacity: formTrimmed(formData, "capacity") ?? "",
    availabilityStatus: formString(formData, "availabilityStatus") || "AVAILABLE",
  };
}

export function initialRoomFromForm(formData: FormData) {
  if (formString(formData, "initialRoomName").trim() === "") {
    return undefined;
  }
  return {
    roomName: formString(formData, "initialRoomName"),
    monthlyPrice: formString(formData, "initialRoomPrice"),
    depositAmount: formString(formData, "initialRoomDeposit") || "0",
    roomSizeM2: formTrimmed(formData, "initialRoomSize") ?? "",
    capacity: formTrimmed(formData, "initialRoomCapacity") ?? "",
    availabilityStatus: formString(formData, "initialRoomAvailability") || "AVAILABLE",
  };
}
