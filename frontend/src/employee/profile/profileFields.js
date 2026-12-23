import {
  Calendar,
  Contact,
  MapPin,
  NotebookText,
  Phone,
  User,
  Users,
} from "lucide-react";

export const profileSections = [
  {
    title: "Personal Details",
    fields: [
      {
        key: "firstName",
        maxLength: 100,
        label: "First Name",
        icon: User,
        required: true,
        autoComplete: "given-name",
      },
      {
        key: "lastName",
        maxLength: 100,
        label: "Last Name",
        icon: User,
        required: true,
        autoComplete: "family-name",
      },
      {
        key: "dateOfBirth",
        label: "Date of Birth",
        icon: Calendar,
        type: "date",
        required: true,
        autoComplete: "bday",
      },
      {
        key: "bio",
        maxLength: 500,
        label: "Bio",
        icon: NotebookText,
        multiline: true,
        wide: true,
      },
    ],
  },
  {
    title: "Contact Details",
    fields: [
      {
        key: "phoneNumber",
        label: "Phone Number",
        icon: Phone,
        type: "tel",
        required: true,
        autoComplete: "tel",
      },
      {
        key: "address",
        maxLength: 500,
        label: "Current Residential Address",
        icon: MapPin,
        multiline: true,
        autoComplete: "street-address",
      },
    ],
  },
  {
    title: "Emergency Contact",
    fields: [
      {
        key: "emergencyContact.name",
        maxLength: 100,
        label: "Contact Name",
        icon: Contact,
        autoComplete: "off",
      },
      {
        key: "emergencyContact.relationship",
        maxLength: 50,
        label: "Relationship",
        icon: Users,
        placeholder: "e.g. Parent, spouse or friend",
        autoComplete: "off",
      },
      {
        key: "emergencyContact.phoneNumber",
        label: "Contact Number",
        icon: Phone,
        type: "tel",
        autoComplete: "off",
      },
    ],
  },
];

const fields = profileSections.flatMap((section) => section.fields);

export function fieldValue(profile, key) {
  const [field, child] = key.split(".");
  return child ? profile[field]?.[child] : profile[field];
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    date.getTime() <= Date.now() && date.toISOString().slice(0, 10) === value
  );
}

// Only declared inputs participate in validation and patch construction.
export function prepareUpdates(profile, form) {
  const errors = {};
  const updates = {};
  const contact = {};
  let contactChanged = false;

  for (const { key, required, type, maxLength } of fields) {
    const value = form.get(key)?.trim() || null;
    const saved =
      fieldValue(profile, key)?.replace(/\r\n/g, "\n").trim() || null;
    if (!value && required) {
      errors[key] = "This field is required.";
    } else if (maxLength && value?.length > maxLength) {
      errors[key] = "Use at most " + maxLength + " characters.";
    } else if (value && type === "tel" && !/^\+?\d{10,15}$/.test(value)) {
      errors[key] = "Enter 10 to 15 digits with an optional leading +.";
    } else if (value && type === "date" && !validDate(value)) {
      errors[key] = "Enter a valid date of birth that is not in the future.";
    }

    if (key.startsWith("emergencyContact.")) {
      contact[key.split(".")[1]] = value;
      if (value !== saved) contactChanged = true;
    } else if (value !== saved) {
      updates[key] = value;
    }
  }

  const hasContact = Object.values(contact).some(Boolean);
  if (hasContact) {
    for (const [key, value] of Object.entries(contact)) {
      if (!value)
        errors["emergencyContact." + key] =
          "Complete this field or clear all three contact fields.";
    }
  }
  if (contactChanged) updates.emergencyContact = hasContact ? contact : null;
  return { updates, errors };
}
