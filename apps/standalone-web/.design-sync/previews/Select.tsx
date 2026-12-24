import { Select } from "swipestats";

export const Placeholder = () => (
  <Select
    placeholder="Pick a provider"
    options={[
      { value: "tinder", label: "Tinder" },
      { value: "hinge", label: "Hinge" },
      { value: "bumble", label: "Bumble" },
    ]}
  />
);

export const WithValue = () => (
  <Select
    aria-label="Provider"
    defaultValue="tinder"
    className="w-56"
    options={[
      { value: "tinder", label: "Tinder" },
      { value: "hinge", label: "Hinge" },
      { value: "bumble", label: "Bumble" },
    ]}
  />
);

export const Small = () => (
  <Select
    size="sm"
    value="week"
    options={[
      { value: "day", label: "Day" },
      { value: "week", label: "Week" },
      { value: "month", label: "Month" },
    ]}
    aria-label="Time range"
  />
);

export const Disabled = () => (
  <Select
    disabled
    placeholder="Pick a provider"
    options={[
      { value: "tinder", label: "Tinder" },
      { value: "hinge", label: "Hinge" },
    ]}
  />
);
