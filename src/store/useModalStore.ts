import { create } from 'zustand';

export type ModalType =
  | 'HELP_DETAIL'
  | 'GITHUB_UPDATE'
  | 'WIZARD_GUIDE'
  | 'REBOOT_GUIDANCE'
  | 'POST_REBOOT_COLLECTION'
  | 'SETTINGS';

interface ModalState {
  activeModal: ModalType | null;
  modalData: any;
  modalCloseLocked: boolean;
  setModalCloseLocked: (locked: boolean) => void;
  openModal: (type: ModalType, data?: any) => void;
  closeModal: () => void;
}

export const useModalStore = create<ModalState>((set) => ({
  activeModal: null,
  modalData: null,
  modalCloseLocked: false,
  setModalCloseLocked: (modalCloseLocked) => set({ modalCloseLocked }),
  openModal: (type, data = null) => set({ activeModal: type, modalData: data, modalCloseLocked: false }),
  closeModal: () => set({ activeModal: null, modalData: null, modalCloseLocked: false }),
}));
