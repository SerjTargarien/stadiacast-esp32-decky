import { Field, PanelSectionRow } from "@decky/ui";
import { useState, type ReactNode } from "react";
import { RiArrowDownSFill, RiArrowUpSFill } from "react-icons/ri";

// Open/closed per section, kept while the Quick Access Menu closes and opens.
const openSections = new Set<string>();

/** A row that shows or hides the rows below it. */
export function Collapsible({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(openSections.has(id));
  const toggle = () => {
    if (open) openSections.delete(id);
    else openSections.add(id);
    setOpen(!open);
  };
  return (
    <>
      <PanelSectionRow>
        <Field
          label={title}
          description={description}
          focusable
          onActivate={toggle}
          onOKActionDescription={open ? "Hide" : "Show"}
          bottomSeparator={open ? "none" : "standard"}
        >
          {open ? <RiArrowUpSFill size="1.5em" /> : <RiArrowDownSFill size="1.5em" />}
        </Field>
      </PanelSectionRow>
      {open && children}
    </>
  );
}
