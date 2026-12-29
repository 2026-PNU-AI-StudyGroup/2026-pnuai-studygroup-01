import { profileImageService } from "@/app/api/profile-images/_lib/profile-image-service";
import { getCurrentOperationalApiActor } from "@/modules/identity/infrastructure/operational-actor";

export async function DELETE() {
  const actor = await getCurrentOperationalApiActor();
  if (actor instanceof Response) return actor;
  await profileImageService().remove(actor);
  return new Response(null, { status: 204 });
}
