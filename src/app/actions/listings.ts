"use server";

import { redirect } from "next/navigation";
import { formString, redirectTarget, urlWithResult } from "@/lib/action-utils";
import { getActiveActor } from "@/server/session";
import {
  addRoom,
  createListing,
  moderateListing,
  updateListing,
  updateRoom,
} from "@/server/services/listings";
import { initialRoomFromForm, listingFieldsFromForm, roomFieldsFromForm } from "@/app/actions/form-parsers";

export async function createListingAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/owner/listings");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await createListing(actor, {
    ...listingFieldsFromForm(formData),
    initialRoom: initialRoomFromForm(formData),
  });
  if (result.ok) {
    redirect(
      urlWithResult(
        `/owner/listings/${result.data.listingId}`,
        result,
        "LISTING_CREATED",
      ),
    );
  }
  redirect(urlWithResult(target, result));
}

export async function updateListingAction(formData: FormData): Promise<void> {
  const listingId = formString(formData, "listingId");
  const target = redirectTarget(formData, `/owner/listings/${listingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await updateListing(actor, listingId, listingFieldsFromForm(formData));
  redirect(urlWithResult(target, result, "LISTING_UPDATED"));
}

export async function addRoomAction(formData: FormData): Promise<void> {
  const listingId = formString(formData, "listingId");
  const target = redirectTarget(formData, `/owner/listings/${listingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await addRoom(actor, { listingId, ...roomFieldsFromForm(formData) });
  redirect(urlWithResult(target, result, "ROOM_ADDED"));
}

export async function updateRoomAction(formData: FormData): Promise<void> {
  const listingId = formString(formData, "listingId");
  const roomId = formString(formData, "roomId");
  const target = redirectTarget(formData, `/owner/listings/${listingId}`);
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await updateRoom(actor, { listingId, roomId, ...roomFieldsFromForm(formData) });
  redirect(urlWithResult(target, result, "ROOM_UPDATED"));
}

export async function moderateListingAction(formData: FormData): Promise<void> {
  const target = redirectTarget(formData, "/admin/listings");
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(target)}`);
  }
  const result = await moderateListing(actor, {
    listingId: formString(formData, "listingId"),
    action: formString(formData, "action"),
  });
  redirect(urlWithResult(target, result, "LISTING_MODERATED"));
}
