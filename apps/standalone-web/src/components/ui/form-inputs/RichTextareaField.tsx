"use client";

import * as React from "react";
import type { Control, FieldPath, FieldValues, Path } from "react-hook-form";

import type { JSONContent } from "@tiptap/core";
import {
  Controller,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  getFormFieldIds,
  mergeAriaDescribedBy,
} from "../form-new";

/**
 * Form field wrapper for Tiptap rich text editor
 * This is a placeholder/template for when you want to use TiptapEditor in forms.
 *
 * NOTE: You'll need to import TiptapEditor from your app's components
 * since it's not in the shared UI package.
 *
 * Usage in your app:
 *
 * import { RichTextareaField } from "@acme/ui/form-inputs/rich-textarea-field";
 * import { TiptapEditor } from "@/components/tiptap/TiptapEditor";
 *
 * <RichTextareaField
 *   control={form.control}
 *   name="description"
 *   label="Description"
 *   placeholder="Enter rich text..."
 *   editorComponent={TiptapEditor}
 * />
 */

interface RichTextareaFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
  placeholder?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
  required?: boolean;
  maxLength?: number;
  /**
   * Pass your TiptapEditor component here since it's app-specific
   */
  editorComponent: React.ComponentType<{
    content: JSONContent | string;
    onChange: (json: JSONContent, text: string, markdown: string) => void;
    placeholder?: string;
    editable?: boolean;
    className?: string;
    showToolbar?: boolean;
    enableMentions?: boolean;
    contentType?: "markdown" | "json";
  }>;
  /**
   * Optional: If you need to store both JSON and text, provide the text field name
   * This will automatically update both fields
   */
  textFieldName?: Path<TFieldValues>;
  /**
   * Optional: If you need to store markdown, provide the markdown field name
   * This will automatically update the markdown field with converted content
   */
  markdownFieldName?: Path<TFieldValues>;
  /**
   * Optional: Additional props to pass to the editor component
   */
  editorProps?: {
    showToolbar?: boolean;
    enableMentions?: boolean;
    contentType?: "markdown" | "json";
  };
}

export function RichTextareaField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  placeholder,
  description,
  disabled,
  className,
  required,
  maxLength = 2000,
  editorComponent: EditorComponent,
  textFieldName,
  markdownFieldName,
  editorProps,
}: RichTextareaFieldProps<TFieldValues, TName>) {
  const baseId = React.useId();
  const ids = getFormFieldIds(baseId);
  return (
    <OptionalOutput control={control} name={textFieldName}>
      {(textField) => (
        <OptionalOutput control={control} name={markdownFieldName}>
          {(markdownField) => (
            <Controller
              control={control}
              name={name}
              render={({ field, fieldState }) => {
                const output = markdownField ?? textField;
                const characterCount =
                  typeof output?.value === "string" ? output.value.length : 0;

                return (
                  <Field
                    className={className}
                    data-invalid={fieldState.invalid}
                    role="group"
                    tabIndex={-1}
                    ref={field.ref}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget))
                        field.onBlur();
                    }}
                    aria-invalid={fieldState.invalid}
                    aria-labelledby={label ? ids.labelId : undefined}
                    aria-describedby={mergeAriaDescribedBy(
                      description ? ids.descriptionId : undefined,
                      fieldState.invalid ? ids.errorId : undefined,
                    )}
                  >
                    {label && (
                      <FieldLabel id={ids.labelId}>
                        {label}
                        {required && (
                          <span className="text-destructive ml-1">*</span>
                        )}
                      </FieldLabel>
                    )}
                    <EditorComponent
                      content={field.value}
                      onChange={(json, text, markdown) => {
                        field.onChange(json);
                        textField?.onChange(text);
                        markdownField?.onChange(markdown);
                      }}
                      placeholder={placeholder}
                      editable={!disabled && !field.disabled}
                      className="min-h-[100px]"
                      {...editorProps}
                    />
                    {description && (
                      <FieldDescription id={ids.descriptionId}>
                        {description}
                      </FieldDescription>
                    )}
                    <div className="flex items-center justify-between">
                      {fieldState.invalid && (
                        <FieldError
                          id={ids.errorId}
                          errors={[fieldState.error]}
                        />
                      )}
                      {maxLength && (
                        <span className="text-muted-foreground text-xs">
                          {characterCount}/{maxLength} characters
                        </span>
                      )}
                    </div>
                  </Field>
                );
              }}
            />
          )}
        </OptionalOutput>
      )}
    </OptionalOutput>
  );
}

// Register derived values only when requested. Falling back to the primary
// name can disable the editor or overwrite its JSON during submission.
function OptionalOutput<T extends FieldValues>({
  control,
  name,
  children,
}: {
  control: Control<T>;
  name?: Path<T>;
  children: (field?: {
    value: unknown;
    onChange: (value: string) => void;
  }) => React.ReactElement;
}) {
  return name ? (
    <Controller
      control={control}
      name={name}
      render={({ field }) => children(field)}
    />
  ) : (
    children()
  );
}
