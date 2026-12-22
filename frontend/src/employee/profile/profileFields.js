import { Calendar, Contact, MapPin, NotebookText, Phone, User } from "lucide-react";

export const profileFields = [
  { key: "name", label: "Full Name", icon: User, required: true, autoComplete: "name" },
  { key: "dob", label: "Date of Birth", icon: Calendar, type: "date", required: true, autoComplete: "bday" },
  { key: "mobile", label: "Phone Number", icon: Phone, type: "tel", required: true, autoComplete: "tel" },
  {
    key: "emergencyContact",
    label: "Emergency Contact",
    icon: Contact,
    placeholder: "Contact name and phone number",
    autoComplete: "off",
  },
  { key: "bio", label: "Bio", icon: NotebookText, multiline: true },
  {
    key: "address",
    label: "Current Residential Address",
    icon: MapPin,
    multiline: true,
    autoComplete: "street-address",
  },
];
