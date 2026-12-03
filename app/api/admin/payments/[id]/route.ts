import { NextRequest, NextResponse } from 'next/server';
import type { DriveFolderSummary } from '@/lib/services/consultation-drive-service';
import { fetchDriveFolderSummary } from '@/lib/services/consultation-drive-service';
import { getSupabaseAdminClient } from '@/lib/utils/supabase-admin';
import { verifyAdminSession } from '@/lib/admin/auth';

async function fetchPaymentDetail(id: string) {
  const supabase = getSupabaseAdminClient();

  const { data: row, error } = await supabase
    .from('user_payment_stages')
    .select(
      `
        id,
        user_id,
        consultation_id,
        stage_template_id,
        status,
        request_amount,
        requested_at,
        requested_by,
        paid_amount,
        paid_at,
        payment_key,
        updated_at,
        stage_template:payment_stage_templates(id, stage_order, code, title, description, default_amount),
        consultation:consultations(id, name, phone, email, address, address_detail, created_at)
      `
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[admin/payments] detail fetch error', error);
    throw new Error('결제 정보를 불러오지 못했습니다.');
  }

  if (!row) {
    return null;
  }

  const { data: driveRow, error: driveError } = await supabase
    .from('consultation_drive_folders')
    .select('id, drive_folder_id, drive_folder_name, status, updated_at, metadata')
    .eq('user_payment_stage_id', row.id)
    .maybeSingle();

  if (driveError) {
    console.error('[admin/payments] drive folder fetch error', driveError);
  }

  let driveFolderSummary: DriveFolderSummary | null = null;
  if (driveRow?.drive_folder_id && driveRow.status !== 'dry_run') {
    try {
      driveFolderSummary = await fetchDriveFolderSummary(driveRow.drive_folder_id);

      if (driveFolderSummary && Array.isArray((driveRow.metadata as any)?.templates)) {
        const templateOrder = new Map<string, number>();
        (driveRow.metadata as any).templates.forEach((template: Record<string, unknown>, index: number) => {
          const templateFolderId = typeof template?.folderId === 'string'
            ? (template.folderId as string)
            : typeof template?.folder_id === 'string'
              ? (template.folder_id as string)
              : null;
          if (templateFolderId) {
            templateOrder.set(templateFolderId, index);
          }
        });

        driveFolderSummary.folders.sort((a, b) => {
          const orderA = a.id ? templateOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          const orderB = b.id ? templateOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          if (orderA !== orderB) {
            return orderA - orderB;
          }
          return a.name.localeCompare(b.name, 'ko');
        });
      }
    } catch (summaryError) {
      console.error('[admin/payments] drive folder summary error', summaryError);
    }
  } else if (Array.isArray((driveRow as any)?.metadata?.templates)) {
    const fallbackFolders = (driveRow as any).metadata.templates
      .filter((template: Record<string, unknown>) => typeof template?.name === 'string')
      .map((template: Record<string, unknown>) => {
        const templateFolderId = typeof template?.folderId === 'string'
          ? (template.folderId as string)
          : typeof template?.folder_id === 'string'
            ? (template.folder_id as string)
            : null;
        return {
          id: templateFolderId,
          name: template.name as string,
          hasFiles: null
        };
      });

    driveFolderSummary = {
      fetchedAt: new Date().toISOString(),
      folders: fallbackFolders,
      root: {
        hasFiles: null,
        sampleFiles: []
      }
    };
  }

  let requestedByAdmin: { id: string; username: string } | null = null;
  if (row.requested_by) {
    const { data: adminRow, error: adminError } = await supabase
      .from('admin_users')
      .select('id, username')
      .eq('id', row.requested_by)
      .maybeSingle();

    if (!adminError && adminRow) {
      requestedByAdmin = adminRow;
    }
  }

  return {
    id: row.id,
    userId: row.user_id,
    consultationId: row.consultation_id,
    stageTemplateId: row.stage_template_id,
    status: row.status,
    requestAmount: row.request_amount !== null ? Number(row.request_amount) : null,
    requestedAt: row.requested_at,
    requestedBy: row.requested_by,
    paidAmount: row.paid_amount !== null ? Number(row.paid_amount) : null,
    paidAt: row.paid_at,
    paymentKey: row.payment_key,
    updatedAt: row.updated_at,
    stageTemplate: row.stage_template && !Array.isArray(row.stage_template)
      ? {
          id: (row.stage_template as any).id,
          stageOrder: (row.stage_template as any).stage_order,
          code: (row.stage_template as any).code,
          title: (row.stage_template as any).title,
          description: (row.stage_template as any).description,
          defaultAmount: (row.stage_template as any).default_amount !== null ? Number((row.stage_template as any).default_amount) : null
        }
      : null,
    consultation: row.consultation ?? null,
    requestedByAdmin,
    driveFolder: driveRow
      ? {
          id: driveRow.id,
          driveFolderId: driveRow.drive_folder_id,
          driveFolderName: driveRow.drive_folder_name,
          status: driveRow.status,
          metadata: driveRow.metadata ?? null,
          updatedAt: driveRow.updated_at,
          summary: driveFolderSummary
        }
      : null
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authResult = await verifyAdminSession();
    if (!authResult.success) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const payment = await fetchPaymentDetail(params.id);
    if (!payment) {
      return NextResponse.json({ error: '해당 결제 정보를 찾을 수 없습니다.' }, { status: 404 });
    }

    return NextResponse.json({ payment });
  } catch (error) {
    console.error('[admin/payments] detail unexpected error', error);
    return NextResponse.json({ error: '결제 내역을 불러오지 못했습니다.' }, { status: 500 });
  }
}
