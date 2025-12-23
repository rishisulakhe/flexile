# frozen_string_literal: true

class GithubPolicy < ApplicationPolicy
  def show?
    user.present?
  end

  def create?
    user.present?
  end

  def destroy?
    user.present?
  end
end
