import type { Database } from "@/domain/types/database";
import type { ConsultationStatus } from "@/domain/enums/consultation-status";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

import {
  type Paginated,
  paginate,
  rangeFor,
  unwrap,
  unwrapOne,
} from "./query";

export type ConsultationRow =
  Database["public"]["Tables"]["consultations"]["Row"];
export type ConsultationInsert =
  Database["public"]["Tables"]["consultations"]["Insert"];
export type ConsultationUpdate =
  Database["public"]["Tables"]["consultations"]["Update"];

/** The booking student, embedded for the admin list. */
export type ConsultationStudent = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
};

export type ConsultationWithStudent = ConsultationRow & {
  student: ConsultationStudent | null;
};

export type ListOptions = {
  status?: ConsultationStatus;
  page: number;
  perPage: number;
};

/** The admin list's filters. */
export type AdminListOptions = ListOptions & {
  studentId?: string;
  /** Inclusive bounds on `scheduled_at`, as ISO instants. */
  from?: string;
  to?: string;
};

const COLUMNS = "*";

/**
 * Joined through the `consultations_student_id_fkey` relationship, so the
 * admin list is one round trip rather than one per row. The embedded profile
 * is still subject to RLS: it resolves only because admins have a SELECT
 * policy on `profiles`.
 */
const COLUMNS_WITH_STUDENT =
  "*, student:profiles!consultations_student_id_fkey(id, first_name, last_name, email)";

export const consultationRepository = {
  /**
   * One student's consultations.
   *
   * The `student_id` filter is not the security boundary — RLS is — but it
   * keeps the query on the
   * `(student_id, scheduled_at desc)` index instead of making the planner
   * discover the restriction through the policy.
   */
  async paginateForStudent(
    db: AppSupabaseClient,
    studentId: string,
    { status, page, perPage }: ListOptions,
  ): Promise<Paginated<ConsultationRow>> {
    const [from, to] = rangeFor(page, perPage);

    let query = db
      .from("consultations")
      .select(COLUMNS, { count: "exact" })
      .eq("student_id", studentId);

    if (status) {
      query = query.eq("status", status);
    }

    const result = await query
      .order("scheduled_at", { ascending: false })
      .range(from, to);

    const rows = unwrap(result, "consultations.paginateForStudent") ?? [];

    return paginate(rows, result.count ?? 0, page, perPage);
  },

  /**
   * Every consultation in the system. Only an admin's session can see them.
   *
   * Each filter is applied only when supplied, so an unfiltered call produces
   * the same query it always did — no `where true` clauses for the planner to
   * work around.
   */
  async paginateAll(
    db: AppSupabaseClient,
    { status, studentId, from: scheduledFrom, to: scheduledTo, page, perPage }: AdminListOptions,
  ): Promise<Paginated<ConsultationWithStudent>> {
    const [from, to] = rangeFor(page, perPage);

    let query = db
      .from("consultations")
      .select(COLUMNS_WITH_STUDENT, { count: "exact" });

    if (status) {
      query = query.eq("status", status);
    }

    if (studentId) {
      query = query.eq("student_id", studentId);
    }

    // Inclusive at both ends: the client sends the first and last instant of
    // the chosen days, so `gte`/`lte` is what the admin means by "between".
    if (scheduledFrom) {
      query = query.gte("scheduled_at", scheduledFrom);
    }

    if (scheduledTo) {
      query = query.lte("scheduled_at", scheduledTo);
    }

    const result = await query
      .order("scheduled_at", { ascending: false })
      .range(from, to);

    const rows = unwrap(result, "consultations.paginateAll") ?? [];

    return paginate(
      rows as unknown as ConsultationWithStudent[],
      result.count ?? 0,
      page,
      perPage,
    );
  },

  /**
   * Returns null both when the row does not exist and when RLS hides it from
   * this caller — the two are indistinguishable on purpose. A student probing
   * ids learns nothing about whose consultations exist, because every answer
   * is the same 404.
   */
  async findById(
    db: AppSupabaseClient,
    id: string,
  ): Promise<ConsultationRow | null> {
    return unwrap(
      await db.from("consultations").select(COLUMNS).eq("id", id).maybeSingle(),
      "consultations.findById",
    );
  },

  async insert(
    db: AppSupabaseClient,
    attributes: ConsultationInsert,
  ): Promise<ConsultationRow> {
    return unwrapOne(
      await db.from("consultations").insert(attributes).select(COLUMNS).single(),
      "consultations.insert",
    );
  },

  async update(
    db: AppSupabaseClient,
    id: string,
    attributes: ConsultationUpdate,
  ): Promise<ConsultationRow> {
    return unwrapOne(
      await db
        .from("consultations")
        .update(attributes)
        .eq("id", id)
        .select(COLUMNS)
        .single(),
      "consultations.update",
    );
  },
};
