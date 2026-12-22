import { Calendar, Contact, MapPin, NotebookText, Phone, User, Users } from "lucide-react";

export const profileSections = [
  {
    title: "Personal Details",
    fields: [
      { key: "firstName", label: "First Name", icon: User, required: true, autoComplete: "given-name" },
      { key: "lastName", label: "Last Name", icon: User, required: true, autoComplete: "family-name" },
      { key: "dob", label: "Date of Birth", icon: Calendar, type: "date", required: true, autoComplete: "bday" },
      { key: "bio", label: "Bio", icon: NotebookText, multiline: true, wide: true },
    ],
  },
  {
    title: "Contact Details",
    fields: [
      { key: "mobile", label: "Phone Number", icon: Phone, type: "tel", required: true, autoComplete: "tel" },
      { key: "address", label: "Current Residential Address", icon: MapPin, multiline: true, autoComplete: "street-address" },
    ],
  },
  {
    title: "Emergency Contact",
    fields: [
      { key: "emergencyName", label: "Contact Name", icon: Contact, autoComplete: "off" },
      { key: "emergencyRelation", label: "Relationship", icon: Users, placeholder: "e.g. Parent, spouse or friend", autoComplete: "off" },
      { key: "emergencyPhone", label: "Contact Number", icon: Phone, type: "tel", autoComplete: "off" },
    ],
  },
];
