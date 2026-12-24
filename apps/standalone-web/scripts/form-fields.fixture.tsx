import { createRoot } from "react-dom/client";
import { z } from "zod";
import { useForm, zodResolver } from "../src/components/ui/form-new";
import { NumberField } from "../src/components/ui/form-inputs/NumberField";
import { PresetNumberField } from "../src/components/ui/form-inputs/PresetNumberField";
import { TextField } from "../src/components/ui/form-inputs/TextField";
import { NaturalDatePickerField } from "../src/components/ui/form-inputs/DatePickerField";

const schema = z.object({
  budget: z.number().min(10, "Minimum value is 10"),
  other: z.number().optional(),
  tag: z.string(),
  date: z.date().optional(),
});
function Example() {
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      budget: 500,
      other: 50,
      tag: "old",
      date: new Date(2025, 0, 1),
    },
  });
  const duplicate = useForm({ defaultValues: { budget: 999 } });
  return (
    <>
      <form noValidate onSubmit={form.handleSubmit(() => undefined)}>
        <NumberField
          control={form.control}
          name="budget"
          label="Budget"
          required
          allowDecimals
          description="Per month"
        />
        <TextField name="tag" label="Tag" control={form.control} />
        <PresetNumberField
          name="other"
          label="Other"
          description="Other cost"
          control={form.control}
          presets={[
            { label: "Fifty", value: 50 },
            { label: "Sixty", value: 60 },
          ]}
        />
        <NaturalDatePickerField
          control={form.control}
          name="date"
          label="Start date"
        />
        <button type="button" onClick={() => form.setValue("budget", 1234.56)}>
          Prefill
        </button>
        <button type="submit">Submit</button>
        <button
          type="button"
          onClick={() => form.reset({ budget: 900, other: 777, tag: "new" })}
        >
          Reset
        </button>
        <output>{JSON.stringify(form.watch())}</output>
      </form>
      <NumberField
        control={duplicate.control}
        name="budget"
        label="Duplicate"
      />
    </>
  );
}
createRoot(document.body.appendChild(document.createElement("main"))).render(
  <Example />,
);
