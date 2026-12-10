import { packageDisplayName } from '@/lib/planOptions';

export function createPageUrl(pageName: string) {
    return '/' + pageName.replace(/ /g, '-');
}

/**
 * Maps a raw subscription_package value to the canonical plan display name.
 * Delegates to the plan definition object (via normalizePackage + the PLANS
 * table) so no caller can render a plan name that does not exist in the plan
 * definition. Legacy values (standard_plus / prime / prime_plus / enterprise)
 * all normalise to one of the three canonical plans.
 */
export function formatPackageName(pkg?: string): string {
    return packageDisplayName(pkg);
}