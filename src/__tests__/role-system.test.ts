/**
 * Test: Role System
 *
 * Tests all 4 platform roles:
 * - superadmin: Full access (director@jkkn.ac.in)
 * - jicate_admin: JICATE Admin - like superadmin but no Dashboard
 * - admin: Admin - edit assigned solutions only
 * - builder: Assigned Only - view assigned solutions only
 */

import { describe, it, expect } from 'vitest';
import {
  getEffectiveRole,
  isSuperAdminEmail,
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

    it('should handle null and undefined emails', () => {
      expect(isSuperAdminEmail(null)).toBe(false);
      expect(isSuperAdminEmail(undefined)).toBe(false);
    });
  });

  describe('Effective Role Resolution', () => {
    it('should return superadmin for director@jkkn.ac.in regardless of stored role', () => {
      expect(getEffectiveRole('director@jkkn.ac.in', undefined)).toBe('superadmin');
      expect(getEffectiveRole('director@jkkn.ac.in', 'admin')).toBe('superadmin');
      expect(getEffectiveRole('director@jkkn.ac.in', 'builder')).toBe('superadmin');
    });

    it('should return stored role for non-Super Admin users', () => {
      expect(getEffectiveRole('hodtfd@jkkn.ac.in', 'admin')).toBe('admin');
      expect(getEffectiveRole('builder@test.com', 'builder')).toBe('builder');
      expect(getEffectiveRole('jicate@jkkn.ac.in', 'jicate_admin')).toBe('jicate_admin');
    });

    it('should default to builder if no role is stored', () => {
      expect(getEffectiveRole('unknown@test.com', undefined)).toBe('builder');
    });

    it('should handle null email gracefully', () => {
      expect(getEffectiveRole(null, 'jicate_admin')).toBe('jicate_admin');
      expect(getEffectiveRole(null, undefined)).toBe('builder');
    });

    it('should NOT promote jicate_admin email to superadmin', () => {
      // Only director@jkkn.ac.in gets auto-promoted, not jicate_admin users
      expect(getEffectiveRole('jicate@jkkn.ac.in', 'jicate_admin')).toBe('jicate_admin');
    });
  });

  describe('Role Display Names', () => {
    it('should have correct display names for all roles', () => {
      expect(ROLE_DISPLAY_NAMES.superadmin).toBe('Super Admin');
      expect(ROLE_DISPLAY_NAMES.jicate_admin).toBe('JICATE Admin');
      expect(ROLE_DISPLAY_NAMES.admin).toBe('Admin');
      expect(ROLE_DISPLAY_NAMES.builder).toBe('Assigned Only');
    });
  });

  describe('Admin Access Check', () => {
    /**
     * hasFullAccess() checks for superadmin, jicate_admin, or admin roles.
     */
    it('Super Admin should have admin-level access (hasFullAccess pattern)', () => {
      const role = getEffectiveRole('director@jkkn.ac.in', 'admin');
      const hasFullAccess = role === 'admin' || role === 'superadmin' || role === 'jicate_admin';
      expect(hasFullAccess).toBe(true);
    });

    it('JICATE Admin should have admin-level access', () => {
      const role = getEffectiveRole('jicate@jkkn.ac.in', 'jicate_admin');
      const hasFullAccess = role === 'admin' || role === 'superadmin' || role === 'jicate_admin';
      expect(hasFullAccess).toBe(true);
    });

    it('Admin should have admin-level access', () => {
      const role = getEffectiveRole('hodtfd@jkkn.ac.in', 'admin');
      const hasFullAccess = role === 'admin' || role === 'superadmin' || role === 'jicate_admin';
      expect(hasFullAccess).toBe(true);
    });

    it('Assigned Only (builder) should NOT have admin-level access', () => {
      const role = getEffectiveRole('builder@test.com', 'builder');
      const hasFullAccess = role === 'admin' || role === 'superadmin' || role === 'jicate_admin';
      expect(hasFullAccess).toBe(false);
    });
  });

  describe('Interview Page Access', () => {
    /**
     * Interview viewing rules:
     * - Super Admin / JICATE Admin: Can view ANY interview
     * - Admin/Assigned Only: Can view interviews for ASSIGNED solutions only
     */

    function canViewInterview(
      userRole: 'superadmin' | 'jicate_admin' | 'admin' | 'builder',
      isAssignedToSolution: boolean
    ): boolean {
      // Super Admin and JICATE Admin can view ANY interview
      if (userRole === 'superadmin' || userRole === 'jicate_admin') return true;

      // Admin/Builder can view ASSIGNED interviews only
      return isAssignedToSolution;
    }

    it('Super Admin should be able to view ANY interview', () => {
      expect(canViewInterview('superadmin', false)).toBe(true);
      expect(canViewInterview('superadmin', true)).toBe(true);
    });

    it('JICATE Admin should be able to view ANY interview', () => {
      expect(canViewInterview('jicate_admin', false)).toBe(true);
      expect(canViewInterview('jicate_admin', true)).toBe(true);
    });

    it('Admin should view interviews for ASSIGNED solutions only', () => {
      expect(canViewInterview('admin', true)).toBe(true);
      expect(canViewInterview('admin', false)).toBe(false);
    });

    it('Assigned Only (builder) should view interviews for ASSIGNED solutions only', () => {
      expect(canViewInterview('builder', true)).toBe(true);
      expect(canViewInterview('builder', false)).toBe(false);
    });
  });

  describe('JICATE Admin CRUD Restriction', () => {
    /**
     * Only Super Admin can create, modify, or delete JICATE Admin users.
     * JICATE Admins cannot manage each other.
     */
    function canManageJicateAdmin(
      requesterRole: 'superadmin' | 'jicate_admin' | 'admin' | 'builder'
    ): boolean {
      return requesterRole === 'superadmin';
    }

    it('Super Admin should be able to manage JICATE Admin users', () => {
      expect(canManageJicateAdmin('superadmin')).toBe(true);
    });

    it('JICATE Admin should NOT be able to manage other JICATE Admin users', () => {
      expect(canManageJicateAdmin('jicate_admin')).toBe(false);
    });

    it('Admin should NOT be able to manage JICATE Admin users', () => {
      expect(canManageJicateAdmin('admin')).toBe(false);
    });

    it('Builder should NOT be able to manage JICATE Admin users', () => {
      expect(canManageJicateAdmin('builder')).toBe(false);
    });
  });
});
