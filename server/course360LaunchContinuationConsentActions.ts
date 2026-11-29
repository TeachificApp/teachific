import { fireEvent, screen, waitFor, within } from "@testing-library/react";
/** Deliberate user actions through the actual rendered consent panel; never
 * marks acceptance in a hook mock or bypasses production enforcement. */
export async function course360ReviewSyntheticBilling(scope:HTMLElement=document.body) {
 const panel=within(scope).getByRole("region",{name:"Current server billing terms"});
 fireEvent.click(within(panel).getByRole("button",{name:/Load billing terms|Reload billing terms/}));
 await waitFor(()=>{if(!within(panel).queryByRole("checkbox"))throw new Error("Awaiting actual rendered server billing disclosure");});
 const checkbox=within(panel).getByRole("checkbox") as HTMLInputElement;
 if(!checkbox.checked)fireEvent.click(checkbox);
 await waitFor(()=>{if(!checkbox.checked)throw new Error("Awaiting explicit rendered acknowledgement");});
}
