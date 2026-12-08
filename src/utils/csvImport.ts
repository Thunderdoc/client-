import * as XLSX from 'xlsx';
import type { DirectoryEntry, ProviderKind, UserProfile } from '../types/fieldForce';

export interface CsvImportResult {
  entries: DirectoryEntry[];
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseDirectoryCsv(
  csvText: string,
  actor: UserProfile,
  nowIso: string
): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { entries: [], errors: ['CSV file is empty.'] };
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = header.includes('name') && header.includes('area');
  const startIdx = hasHeader ? 1 : 0;

  const colIndex = (colName: string, fallbackIdx: number): number => {
    if (!hasHeader) return fallbackIdx;
    const found = header.indexOf(colName);
    return found >= 0 ? found : fallbackIdx;
  };

  const idxKind = colIndex('kind', 0);
  const idxName = colIndex('name', 1);
  const idxSpecialty = colIndex('specialty', 2);
  const idxArea = colIndex('area', 3);
  const idxRegion = colIndex('region', 4);
  const idxTeamId = colIndex('teamid', 5);
  const idxMrId = colIndex('assignedmrid', 6);
  const idxPhone = colIndex('phone', 7);
  const idxNotes = colIndex('notes', 8);

  const entries: DirectoryEntry[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const rowNum = i + 1;
    const rawKind = (cols[idxKind] || 'DOCTOR').toUpperCase();
    const kind: ProviderKind | null =
      rawKind === 'DOCTOR' || rawKind === 'CHEMIST' ? rawKind : null;
    const name = (cols[idxName] || '').trim();
    const specialty = (cols[idxSpecialty] || (kind === 'CHEMIST' ? 'Retail Pharmacy' : 'General Physician')).trim();
    const area = (cols[idxArea] || '').trim();
    const rawRegion = (cols[idxRegion] || '').trim();
    const region =
      rawRegion.toLowerCase() === 'west bengal'
        ? 'West Bengal'
        : rawRegion.toLowerCase() === 'bihar'
          ? 'Bihar'
          : null;
    const teamId = (cols[idxTeamId] || (region === 'West Bengal' ? 'team-wb-1' : 'team-br-1')).trim();
    const assignedMrId = (cols[idxMrId] || 'mr-patna-1').trim();
    const phone = (cols[idxPhone] || '').trim();
    const notes = (cols[idxNotes] || '').trim();

    if (!kind) {
      errors.push(`Row ${rowNum}: Invalid kind "${rawKind}" (must be DOCTOR or CHEMIST).`);
      continue;
    }
    if (name.length < 2) {
      errors.push(`Row ${rowNum}: Name is required.`);
      continue;
    }
    if (area.length < 2) {
      errors.push(`Row ${rowNum}: Area is required.`);
      continue;
    }
    if (!region) {
      errors.push(`Row ${rowNum}: Region must be "Bihar" or "West Bengal".`);
      continue;
    }

    const safeSlug = `${kind.toLowerCase()}-${Date.now()}-${i}`;
    entries.push({
      id: safeSlug,
      kind,
      name,
      specialty,
      area,
      region,
      teamId,
      assignedMrId,
      phone: phone || undefined,
      notes: notes || undefined,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });
  }

  return { entries, errors };
}

export function extractCsvFromExcelBuffer(buffer: ArrayBuffer): string {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return '';
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_csv(sheet);
}
