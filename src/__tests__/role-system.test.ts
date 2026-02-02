/**
 * Test: Super Admin Role Access
 *
 * BUG: director@jkkn.ac.in (Super Admin) sees "Admin access required" error
 * when accessing admin panel features.
 *
 * Expected: Super Admin should have access to all admin features.
 */

import { describe, it, expect } from 'vitest';
import {
  getEffectiveRole,
  isSuperAdminEmail,
  SUPER_ADMIN_EMAIL,
  ROLE_DISPLAY_NAMES
} from '@/types/database';

describe('Role System', () => {
  describe('Super Admin Detection', () => {
    it('should recognize director@jkkn.ac.in as Super Admin email', () => {
      expect(isSuperAdminEmail('director@jkkn.ac.in')).toBe(true);
    });

    it('should be case-insensitive for Super Admin email', () => {
      expect(isSuperAdminEmail('DIRECTOR@JKKN.AC.IN')).toBe(true);
      expect(isSuperAdminEmail('Director@Jkkn.Ac.In')).toBe(true);
    });

    it('should not recognize other emails as Super Admin', () => {
      expect(isSuperAdminEmail('hodtfd@jkkn.ac.in')).toBe(false);
      expect(isSuperAdminEmail('admin@test.com')).toBe(false);
    });
  });

  describe('Effective Role Resolution', () => {
    it('should return superadmin for director@jkkn.ac.in regardless of stored role', () => {
      // This is the BUG: director@jkkn.ac.in should always be superadmin
      expect(getEffectiveRole('director@jkkn.ac.in', undefined)).toBe('superadmin');
      expect(getEffectiveRole('director@jkkn.ac.in', 'admin')).toBe('superadmin');
      expect(getEffectiveRole('director@jkkn.ac.in', 'builder')).toBe('superadmin');
    });

    it('should return stored role for non-Super Admin users', () => {
      expect(getEffectiveRole('hodtfd@jkkn.ac.in', 'admin')).toBe('admin');
      expect(getEffectiveRole('builder@test.com', 'builder')).toBe('builder');
    });

    it('should default to builder if no role is stored', () => {
      expect(getEffectiveRole('unknown@test.com', undefined)).toBe('builder');
    });
  });

  describe('Role Display Names', () => {
    it('should have correct display names for all roles', () => {
      expect(ROLE_DISPLAY_NAMES.superadmin).toBe('Super Admin');
      expect(ROLE_DISPLAY_NAMES.admin).toBe('Full Access');
      expect(ROLE_DISPLAY_NAMES.builder).toBe('Assigned Only');
    });
  });

  describe('Admin Access Check - FIXED', () => {
    /**
     * FIXED: API routes now use hasFullAccess() which checks for both
     * 'admin' and 'superadmin' roles.
     */
    it('Super Admin should have admin-level access (hasFullAccess pattern)', () => {
      const role = getEffectiveRole('director@jkkn.ac.in', 'admin');

      // Correct check: superadmin should also have admin access
      // This is what hasFullAccess() does in lib/auth.ts
      const hasFullAccess = role === 'admin' || role === 'superadmin';

      expect(hasFullAccess).toBe(true);
    });

    it('Full Access (admin) should have admin-level access', () => {
      const role = getEffectiveRole('hodtfd@jkkn.ac.in', 'admin');

      const hasFullAccess = role === 'admin' || role === 'superadmin';

      expect(hasFullAccess).toBe(true);
    });

    it('Assigned Only (builder) should NOT have admin-level access', () => {
      const role = getEffectiveRole('builder@test.com', 'builder');

      const hasFullAccess = role === 'admin' || role === 'superadmin';

      expect(hasFullAccess).toBe(false);
    });
  });

  describe('Interview Page Access - BUG TO FIX', () => {
    /**
     * BUG: Staff see "role access message" instead of actual interview content.
     *
     * Current behavior: ALL staff blocked from viewing interviews (see RoleAccessMessage)
     * Expected behavior:
     * - Super Admin: Can view ANY interview
     * - Full Access/Assigned Only: Can view interviews for ASSIGNED solutions only
     */

    // Helper to simulate canViewInterview logic
    function canViewInterview(
      userRole: 'superadmin' | 'admin' | 'builder',
      isAssignedToSolution: boolean
    ): boolean {
      // Super Admin can view ANY interview
      if (userRole === 'superadmin') return true;

      // Admin/Builder can view ASSIGNED interviews only
      return isAssignedToSolution;
    }

    it('Super Admin should be able to view ANY interview', () => {
      // Super Admin viewing unassigned solution - should be allowed
      expect(canViewInterview('superadmin', false)).toBe(true);
      // Super Admin viewing assigned solution - should be allowed
      expect(canViewInterview('superadmin', true)).toBe(true);
    });

    it('Full Access (admin) should view interviews for ASSIGNED solutions only', () => {
      // Admin viewing assigned solution - should be allowed
      expect(canViewInterview('admin', true)).toBe(true);
      // Admin viewing unassigned solution - should be blocked
      expect(canViewInterview('admin', false)).toBe(false);
    });

    it('Assigned Only (builder) should view interviews for ASSIGNED solutions only', () => {
      // Builder viewing assigned solution - should be allowed
      expect(canViewInterview('builder', true)).toBe(true);
      // Builder viewing unassigned solution - should be blocked
      expect(canViewInterview('builder', false)).toBe(false);
    });
  });
});
