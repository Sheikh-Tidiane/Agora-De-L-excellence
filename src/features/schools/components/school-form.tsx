"use client";

import { SelectField, TextField, TextareaField } from "@/components/shared/form-fields";
import { useActionForm } from "@/components/shared/use-action-form";
import { Button } from "@/components/ui/button";
import { FormError, FormNotice } from "@/features/auth/components/form-parts";
import { sendSchoolRequestAction } from "@/features/schools/actions";
import { schoolRequestSchema, schoolTypeLabels } from "@/features/schools/schemas";

/**
 * « Mon établissement veut participer » : un établissement se fait connaître ; le club le
 * recontacte. Champ piège pour les robots, limite d'envoi côté serveur.
 */
export function SchoolForm() {
  const { form, pending, formError, result, submit, reset } = useActionForm({
    schema: schoolRequestSchema,
    defaultValues: {
      schoolName: "",
      schoolType: "" as never,
      city: "",
      contactName: "",
      contactRole: "",
      phone: "",
      email: "",
      studentCount: "",
      message: "",
      website: "",
    },
    action: sendSchoolRequestAction,
  });

  if (result) {
    return (
      <div>
        <FormNotice>
          Merci ! La demande de {form.getValues("schoolName")} est bien arrivée. Le club vous
          recontacte au {form.getValues("phone")} ou à l’adresse {form.getValues("email")}.
        </FormNotice>
        <Button variant="contour" className="mt-5" onClick={reset}>
          Envoyer une autre demande
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormError message={formError} />
      <fieldset className="flex flex-col gap-5">
        <legend className="surtitre mb-1">L’établissement</legend>
        <TextField
          form={form}
          name="schoolName"
          idPrefix="ecole"
          label="Nom de l’établissement"
          autoComplete="organization"
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            form={form}
            name="schoolType"
            idPrefix="ecole"
            label="Type d’établissement"
            placeholder="Choisir…"
            options={Object.entries(schoolTypeLabels).map(([value, label]) => ({ value, label }))}
          />
          <TextField
            form={form}
            name="city"
            idPrefix="ecole"
            label="Ville ou commune"
            autoComplete="address-level2"
          />
        </div>
        <TextField
          form={form}
          name="studentCount"
          idPrefix="ecole"
          label="Nombre approximatif d’élèves intéressés"
          optional
          inputMode="numeric"
          hint="Une estimation suffit."
        />
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="surtitre mt-3 mb-1">Le contact</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            form={form}
            name="contactName"
            idPrefix="ecole"
            label="Votre nom"
            autoComplete="name"
            autoCapitalize="words"
          />
          <TextField
            form={form}
            name="contactRole"
            idPrefix="ecole"
            label="Votre fonction"
            hint="Directeur, professeur, surveillant…"
            autoComplete="organization-title"
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            form={form}
            name="phone"
            idPrefix="ecole"
            label="Téléphone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
          />
          <TextField
            form={form}
            name="email"
            idPrefix="ecole"
            label="Adresse e-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
        <TextareaField
          form={form}
          name="message"
          idPrefix="ecole"
          label="Message"
          optional
          rows={5}
          hint="Vos disponibilités, vos activités déjà en place, vos questions…"
        />
      </fieldset>
      {/* Champ piège pour les robots : hors écran, hors tabulation, ignoré des lecteurs d'écran. */}
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <label htmlFor="ecole-website">Ne pas remplir</label>
        <input
          id="ecole-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...form.register("website")}
        />
      </div>
      <Button type="submit" variant="action" size="lg" largeur="pleine" disabled={pending}>
        {pending ? "Envoi…" : "Envoyer la demande"}
      </Button>
      <p className="petit text-gris">
        Ces coordonnées servent seulement au club pour vous recontacter au sujet du programme.
      </p>
    </form>
  );
}
